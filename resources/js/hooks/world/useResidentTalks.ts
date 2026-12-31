import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { Resident, ResidentAction } from '../../types/world.ts';
import { api, errorStatus, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentsConversation, Speak } from './useResidentConversations.ts';
import type { BusyResident } from '../../components/world/residents/conversationClaims.ts';
import type { ActionTarget } from '../../components/world/residents/residentActions.ts';
import { createConversationClaims } from '../../components/world/residents/conversationClaims.ts';
import { RESIDENT_BUSY } from '../../components/world/residents/residentActions.ts';
import { useResidentConversations } from './useResidentConversations.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

const INVITE_MS = 30000;

/** A resident who waits for the user to answer them. */
export interface TalkInvite {
	residentId: number;
	name: string;
	key: number;
}

interface ResidentTalksOptions {
	enabled: boolean;
	paused: boolean;
	voiceEnabled: boolean;
	worldId: number | string;
	sessionId: number | string | null;
	residents: Resident[] | undefined;
	live: LiveWorld;
	chatResident: Resident | null;
	onShimmeringChange: (shimmeringResidentIds: number[], fakeShimmeringResidentIds: number[]) => void;
}

export interface ResidentTalks {
	/** What each resident thinks and says right now, by their id. */
	thoughts: Record<number, string | null>;
	think: (residentId: number, line: string | null) => void;
	speech: Record<number, string | null>;
	speak: Speak;
	/** A resident's line to the user or to another resident: true once it is said, false or the reason when it isn't. */
	speakTo: (residentId: number, action: Pick<ResidentAction, 'target' | 'line' | 'expression' | 'pose'>) => Promise<boolean | string>;
	invite: TalkInvite | null;
	inviteUser: (resident: Resident) => void;
	conversations: ResidentsConversation[];
	stopConversation: (conversationId: number) => Promise<void>;
	stopConversationOf: (residentId: number) => void;
	isBusy: (residentId: number) => boolean;
	hold: (residentId: number) => void;
	letGo: (residentId: number) => void;
	/** Lets a resident set off to talk to somebody, unless that person is busy. */
	claim: (residentId: number, target: ActionTarget) => boolean;
	release: (residentId: number, target: ActionTarget) => void;
	getUserBusyWith: () => number | null;
	getBusyResidents: () => BusyResident[];
}

/**
 * What the residents say out loud and think, to each other and to the user,
 * and who is busy with whom meanwhile. A resident is busy while they talk
 * with another, while one of the two walks over, and while something else
 * holds them. The user is busy with whoever they chat with, or whoever is on
 * the way to them or waiting for an answer.
 */
export default function useResidentTalks({ enabled, paused, voiceEnabled, worldId, sessionId, residents, live, chatResident, onShimmeringChange }: ResidentTalksOptions): ResidentTalks {
	const dispatch = useAppDispatch();
	const { residentCommands, residentPositions, residentVoices, playerView, getPositions } = live;
	const [claims] = useState(createConversationClaims);
	const [thoughts, setThoughts] = useState<Record<number, string | null>>({});
	const [speech, setSpeech] = useState<Record<number, string | null>>({});
	const [invite, setInvite] = useState<TalkInvite | null>(null);
	const heldResidents = useRef(new Set<number>());
	const chatResidentId = chatResident?.id ?? null;
	if (invite && invite.residentId === chatResidentId) setInvite(null);

	const think = useCallback((residentId: number, line: string | null) => setThoughts((current) => ({ ...current, [residentId]: line })), []);
	const showSpeech = useCallback((residentId: number, line: string | null) => {
		setSpeech((current) => ({ ...current, [residentId]: line }));
		if (line) think(residentId, null);
	}, [think]);

	const { conversations, start: startConversation, stop: stopConversation, speak, isBusy: isInConversation, conversationOf } = useResidentConversations({
		enabled,
		paused,
		voiceEnabled,
		worldId,
		sessionId,
		residents,
		residentCommands,
		residentPositions,
		residentVoices,
		getPositions,
		getView: () => playerView.current,
		onSpeech: showSpeech,
		onShimmeringChange,
	});

	const stopConversationOf = useCallback((residentId: number) => {
		const conversation = conversationOf(residentId);
		if (conversation) void stopConversation(conversation.id);
	}, [conversationOf, stopConversation]);

	const hold = useCallback((residentId: number) => { heldResidents.current.add(residentId); }, []);
	const letGo = useCallback((residentId: number) => { heldResidents.current.delete(residentId); }, []);
	const isBusy = useCallback((residentId: number) => isInConversation(residentId) || heldResidents.current.has(residentId) || claims.involves(residentId), [isInConversation, claims]);
	const getUserBusyWith = useCallback(() => chatResidentId ?? claims.claimerOf('user'), [chatResidentId, claims]);
	const getBusyResidents = useCallback(() => claims.busyResidents(conversations), [claims, conversations]);

	const claim = useCallback((residentId: number, target: ActionTarget) => {
		if (target === 'user') return (chatResidentId === null || chatResidentId === residentId) && claims.claim(residentId, target);
		const targetId = Number(target);
		return claims.claimerOf(targetId) === residentId || (!isBusy(targetId) && claims.claim(residentId, targetId));
	}, [chatResidentId, claims, isBusy]);
	const release = useCallback((residentId: number, target: ActionTarget) => claims.release(residentId, target === 'user' ? 'user' : Number(target)), [claims]);

	const inviteUser = useCallback((resident: Resident) => setInvite({ residentId: resident.id, name: resident.assistant.name, key: Date.now() }), []);

	const speakTo = useCallback<ResidentTalks['speakTo']>(async (residentId, { target, line = '', expression = null, pose = null }) => {
		const resident = residents?.find((candidate) => candidate.id === residentId);
		if (!resident || !sessionId) return false;
		const session = { world: worldId, session: sessionId, resident: residentId };
		try {
			if (target === 'user') {
				await readJson(await api.post(route('worlds.sessions.residents.observations.store', session), { line, expression }));
				inviteUser(resident);
				await speak(residentId, line, pose, { toUser: true });
				return true;
			}
			const otherId = Number(target);
			const { conversationId } = await readJson<{ conversationId: number }>(await api.post(route('worlds.sessions.residents.conversations.store', session), { with: otherId, line, expression }));
			await startConversation({ conversationId, starterId: residentId, otherId, line, pose });
			return true;
		} catch (error) {
			if (errorStatus(error) === 409) return RESIDENT_BUSY;
			console.error(`[useResidentTalks] ${resident.assistant.name} could not start talking`, error);
			dispatch(toastShown(`${resident.assistant.name} couldn't start talking (${failureReason(error, 'unknown error')})`, 'error'));
			return false;
		}
	}, [residents, worldId, sessionId, speak, inviteUser, startConversation, dispatch]);

	useEffect(() => {
		if (chatResidentId === null) return;
		stopConversationOf(chatResidentId);
		claims.release(chatResidentId, 'user');
	}, [chatResidentId, stopConversationOf, claims]);

	useEffect(() => {
		if (!invite) return undefined;
		const timer = setTimeout(() => {
			setInvite(null);
			claims.release(invite.residentId, 'user');
		}, INVITE_MS);
		return () => clearTimeout(timer);
	}, [invite, claims]);

	return {
		thoughts, think, speech, speak, speakTo, invite, inviteUser,
		conversations, stopConversation, stopConversationOf,
		isBusy, hold, letGo, claim, release, getUserBusyWith, getBusyResidents,
	};
}
