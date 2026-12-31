import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { PlayerView, Resident } from '../../types/world.ts';
import { api, ensureOk, errorStatus, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { LineCache } from '../../components/world/audio/worldVoice.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { stripForSpeech } from '../../utils/parsers.ts';
import { synthesizeSpeech } from '../../utils/speech.ts';
import { speakingSeconds } from '../../components/world/residents/residentMotion.ts';
import { isFar, isIdle, turnGap } from '../../components/world/residents/residentDetail.ts';
import { createLineCache, deliverLine, facesPoint, voicesLine } from '../../components/world/audio/worldVoice.ts';
import { speaks } from '../../utils/assistantBody.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

const TURN_GAP_MS = 5000;
const SPEECH_LINGER_MS = 4000;
const PAUSED_RECHECK_MS = 500;

export interface ConversationLine {
	id: number | string;
	residentId: number | null;
	content: string;
}

/** A conversation two residents have with each other. */
export interface ResidentsConversation {
	id: number;
	residentIds: [first: number, second: number];
	names: [first: string, second: string];
	lines: ConversationLine[];
	status: 'active' | 'paused';
}

/** What the server answers when the next line of a conversation is asked for. */
interface ConversationTurn {
	status: 'active' | 'paused';
	message: (ConversationLine & { pose: string | null }) | null;
	shimmeringResidentIds?: number[];
	fakeShimmeringResidentIds?: number[];
}

interface ConversationOpening {
	conversationId: number;
	starterId: number;
	otherId: number;
	line: string;
	pose?: string | null;
}

/** Has a resident say a line, and resolves to how many seconds it takes them. */
export type Speak = (residentId: number, text: string, pose?: string | null, options?: { toUser?: boolean }) => Promise<number>;

type SharedWithLiveWorld = Pick<LiveWorld, 'residentCommands' | 'residentPositions' | 'residentVoices' | 'getPositions'>;

interface ResidentConversationsOptions extends SharedWithLiveWorld {
	enabled: boolean;
	paused?: boolean;
	voiceEnabled?: boolean;
	worldId: number | string;
	sessionId: number | string | null;
	residents: Resident[] | undefined;
	getView: () => PlayerView | null;
	onSpeech: (residentId: number, line: string | null) => void;
	onShimmeringChange: (shimmeringResidentIds: number[], fakeShimmeringResidentIds: number[]) => void;
}

interface ResidentConversations {
	conversations: ResidentsConversation[];
	start: (opening: ConversationOpening) => Promise<void>;
	stop: (conversationId: number) => Promise<void>;
	speak: Speak;
	isBusy: (residentId: number) => boolean;
	conversationOf: (residentId: number) => ResidentsConversation | null;
}

/**
 * Runs the conversations residents start with each other while the user is
 * in the world: one line at a time from whoever did not speak last, at least
 * five seconds apart, until the server stops it for now or the user stops
 * it. Both residents are busy for as long as it runs; a paused world holds
 * it mid-way, and so does everyone in it being more than 60 m from the user.
 */
export function useResidentConversations({ enabled, paused = false, voiceEnabled = false, worldId, sessionId, residents, residentCommands, residentPositions, residentVoices, getPositions, getView, onSpeech, onShimmeringChange }: ResidentConversationsOptions): ResidentConversations {
	const dispatch = useAppDispatch();
	const conversationsRef = useRef(new Map<number, ResidentsConversation>());
	const [conversations, setConversations] = useState<ResidentsConversation[]>([]);
	const current = { residents, getPositions, getView, onSpeech, onShimmeringChange, voiceEnabled };
	const latestRef = useRef(current);
	const pausedRef = useRef(paused);
	const lineCacheRef = useRef<LineCache | null>(null);

	useEffect(() => {
		pausedRef.current = paused;
	}, [paused]);

	useEffect(() => {
		latestRef.current = current;
	});

	const publish = useCallback(() => {
		setConversations([...conversationsRef.current.values()].map((conversation) => ({ ...conversation, lines: [...conversation.lines] })));
	}, []);

	const nameOf = (residentId: number) => latestRef.current.residents?.find((resident) => resident.id === residentId)?.assistant.name ?? 'Someone';

	const speak = useCallback<Speak>(async (residentId, text, pose = null, { toUser = false } = {}) => {
		latestRef.current.onSpeech(residentId, text);
		const resident = latestRef.current.residents?.find((candidate) => candidate.id === residentId);
		const position = residentPositions.current.get(residentId);
		const user = latestRef.current.getPositions().user;
		const spoken = stripForSpeech(text);
		const commands = residentCommands.current.get(residentId);
		const seconds = await deliverLine({
			voiced: Boolean(resident && speaks(resident.assistant.body) && position && user && spoken && voicesLine({
				voiceEnabled: latestRef.current.voiceEnabled,
				distance: Math.hypot(position.x - user.x, position.z - user.z),
				facing: facesPoint(latestRef.current.getView(), position),
				toUser,
			})),
			synthesize: async () => {
				if (!resident) return null;
				lineCacheRef.current ??= createLineCache();
				const key = `${resident.assistant.id}:${spoken}`;
				const cached = lineCacheRef.current.get(key);
				if (cached) return cached;
				const audio = await synthesizeSpeech(resident.assistant.id, spoken);
				lineCacheRef.current.set(key, audio);
				return audio;
			},
			play: (audio) => residentVoices.current.get(residentId)?.(audio),
			gesture: () => { if (pose) void commands?.gesture(pose); },
			estimate: () => speakingSeconds(spoken),
			talk: (duration) => commands?.talk(duration),
			onError: (error) => console.error('[useResidentConversations] could not voice a line', error),
		});
		setTimeout(() => latestRef.current.onSpeech(residentId, null), seconds * 1000 + SPEECH_LINGER_MS);
		return seconds;
	}, [residentPositions, residentVoices, residentCommands]);

	const finish = useCallback((conversationId: number) => {
		const conversation = conversationsRef.current.get(conversationId);
		if (!conversation) return;
		conversation.status = 'paused';
		conversationsRef.current.delete(conversationId);
		publish();
	}, [publish]);

	const run = useCallback(async (conversation: ResidentsConversation) => {
		if (!sessionId) return;
		const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
		let wait = TURN_GAP_MS;
		while (conversation.status === 'active') {
			await sleep(wait);
			const everyoneIdle = () => conversation.residentIds.every((residentId) => isIdle(residentPositions.current.get(residentId), latestRef.current.getPositions().user));
			while ((pausedRef.current || everyoneIdle()) && conversation.status === 'active') await sleep(PAUSED_RECHECK_MS);
			if (conversation.status !== 'active') return;
			let data: ConversationTurn;
			try {
				const postures = Object.fromEntries(conversation.residentIds.map((residentId) => [residentId, residentCommands.current.get(residentId)?.posture() ?? 'standing']));
				const response = await api.post(route('worlds.sessions.conversations.turns.store', { world: worldId, session: sessionId, residentConversation: conversation.id }), { positions: latestRef.current.getPositions(), postures });
				if (response.status === 429) {
					const { retryIn } = await response.json() as { retryIn: number | null };
					wait = Math.max(1, retryIn ?? 1) * 1000;
					continue;
				}
				data = await readJson<ConversationTurn>(response);
			} catch (error) {
				dispatch(toastShown(`${conversation.names.join(' and ')} stopped talking: ${failureReason(error, `HTTP ${errorStatus(error)}`)}`, 'error'));
				finish(conversation.id);
				return;
			}
			if (data.shimmeringResidentIds) latestRef.current.onShimmeringChange(data.shimmeringResidentIds, data.fakeShimmeringResidentIds ?? []);
			let seconds = 0;
			if (data.message) {
				const { id, residentId, content, pose } = data.message;
				conversation.lines.push({ id, residentId, content });
				publish();
				if (residentId !== null) seconds = await speak(residentId, content, pose);
			}
			if (data.status === 'paused') {
				finish(conversation.id);
				return;
			}
			const user = latestRef.current.getPositions().user;
			const farAway = conversation.residentIds.every((residentId) => isFar(residentPositions.current.get(residentId), user));
			wait = seconds * 1000 + turnGap(TURN_GAP_MS, farAway);
		}
	}, [worldId, sessionId, speak, publish, finish, residentCommands, residentPositions, dispatch]);

	const start = useCallback(async ({ conversationId, starterId, otherId, line, pose = null }: ConversationOpening) => {
		if (conversationsRef.current.has(conversationId)) return;
		const other = residentCommands.current.get(otherId);
		const starterPosition = residentPositions.current.get(starterId);
		await other?.stop();
		if (starterPosition) other?.faceToward(starterPosition);
		const conversation: ResidentsConversation = {
			id: conversationId,
			residentIds: [starterId, otherId],
			names: [nameOf(starterId), nameOf(otherId)],
			lines: [{ id: `opening-${conversationId}`, residentId: starterId, content: line }],
			status: 'active',
		};
		conversationsRef.current.set(conversationId, conversation);
		publish();
		await speak(starterId, line, pose);
		void run(conversation);
	}, [residentCommands, residentPositions, speak, run, publish]);

	const stop = useCallback(async (conversationId: number) => {
		if (!sessionId || !conversationsRef.current.has(conversationId)) return;
		finish(conversationId);
		try {
			await ensureOk(await api.post(route('worlds.sessions.conversations.pause', { world: worldId, session: sessionId, residentConversation: conversationId })));
		} catch (error) {
			console.error('[useResidentConversations] could not stop a conversation', error);
		}
	}, [worldId, sessionId, finish]);

	const conversationOf = useCallback((residentId: number) => [...conversationsRef.current.values()].find((conversation) => conversation.residentIds.includes(residentId)) ?? null, []);
	const isBusy = useCallback((residentId: number) => conversationOf(residentId) !== null, [conversationOf]);

	useEffect(() => {
		if (enabled) return undefined;
		for (const conversationId of [...conversationsRef.current.keys()]) void stop(conversationId);
		return undefined;
	}, [enabled, stop]);

	useEffect(() => () => {
		for (const conversationId of [...conversationsRef.current.keys()]) void stop(conversationId);
	}, [stop]);

	return { conversations, start, stop, speak, isBusy, conversationOf };
}
