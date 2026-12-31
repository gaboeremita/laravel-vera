import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { QuestOffer, SessionQuestRun } from '../../types/quests.ts';
import type { HandoverRequest, Inventory, Resident } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { CONVERSATION_END_DISTANCE, conversationRangeState } from '../../components/world/residents/conversationRange.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

/** A line the user says as the chat with a resident opens. */
interface OpeningLine {
	key: number;
	residentId: number;
	text: string;
}

interface ResidentChatOptions {
	worldId: number | string;
	sessionId: number | string | null;
	live: LiveWorld;
	onOpen: () => void;
	onInventory: (inventory: Inventory) => void;
	onQuestRun: (run: SessionQuestRun) => void;
}

export interface ResidentChat {
	resident: Resident | null;
	open: (resident: Resident) => void;
	/** Opens the chat with a line the user says first. */
	openWithLine: (resident: Resident, text: string) => void;
	close: () => void;
	isWalkingAway: boolean;
	/** Says a line of the user's in the open chat. */
	actionSender: RefObject<((line: string) => void) | null>;
	isAnswering: boolean;
	openingLine: OpeningLine | null;
	handoverRequest: HandoverRequest | null;
	setHandoverRequest: Dispatch<SetStateAction<HandoverRequest | null>>;
	answerHandoverRequest: (accept: boolean) => Promise<void>;
	questOffer: QuestOffer | null;
	setQuestOffer: Dispatch<SetStateAction<QuestOffer | null>>;
	answerQuestOffer: (accept: boolean) => Promise<void>;
	isQuestOfferOpen: boolean;
	openQuestOffer: () => void;
}

/**
 * Who the user is chatting with, and what that resident has put to them: a
 * request for credits or items, or a quest. The user's answer goes to the
 * server, and `actionSender` then says it in the chat. Walking too far away
 * ends the chat.
 */
export default function useResidentChat({ worldId, sessionId, live, onOpen, onInventory, onQuestRun }: ResidentChatOptions): ResidentChat {
	const dispatch = useAppDispatch();
	const { playerState, residentPositions } = live;
	const [resident, setResident] = useState<Resident | null>(null);
	const [openingLine, setOpeningLine] = useState<OpeningLine | null>(null);
	const [isWalkingAway, setIsWalkingAway] = useState(false);
	const [handoverRequest, setHandoverRequest] = useState<HandoverRequest | null>(null);
	const [questOffer, setQuestOffer] = useState<QuestOffer | null>(null);
	const [isQuestOfferOpen, setIsQuestOfferOpen] = useState(false);
	const [isAnswering, setIsAnswering] = useState(false);
	const actionSender = useRef<((line: string) => void) | null>(null);

	const open = useCallback((nextResident: Resident) => {
		if (!sessionId) {
			dispatch(toastShown(`Open a session of this world to talk with ${nextResident.assistant.name}`, 'error'));
			return;
		}
		setResident(nextResident);
		onOpen();
	}, [sessionId, dispatch, onOpen]);

	const openWithLine = useCallback((nextResident: Resident, text: string) => {
		open(nextResident);
		setOpeningLine({ key: Date.now(), residentId: nextResident.id, text });
	}, [open]);

	const dismissQuestOffer = useCallback(() => {
		setQuestOffer(null);
		setIsQuestOfferOpen(false);
	}, []);
	const close = useCallback(() => {
		setResident(null);
		setIsWalkingAway(false);
		setHandoverRequest(null);
		dismissQuestOffer();
	}, [dismissQuestOffer]);

	useEffect(() => {
		if (!resident) return undefined;
		let frame = 0;
		const checkRange = () => {
			const foot = playerState.current?.footPosition;
			const position = residentPositions.current.get(resident.id);
			if (foot && position) {
				const range = conversationRangeState(Math.hypot(foot.x - position.x, foot.z - position.z));
				if (range === 'ended') {
					dispatch(toastShown(`${resident.assistant.name} is out of talking range (more than ${CONVERSATION_END_DISTANCE} m away)`, 'info'));
					close();
					return;
				}
				setIsWalkingAway(range === 'warning');
			}
			frame = requestAnimationFrame(checkRange);
		};
		frame = requestAnimationFrame(checkRange);
		return () => cancelAnimationFrame(frame);
	}, [resident, playerState, residentPositions, close, dispatch]);

	const sendAnswer = async <Answer extends { line: string }>(url: string, accept: boolean): Promise<Answer | null> => {
		setIsAnswering(true);
		try {
			const body = await readJson<Answer>(await api.post(url, { accept }));
			actionSender.current?.(body.line);
			return body;
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Unable to send your answer'), 'error'));
			return null;
		} finally {
			setIsAnswering(false);
		}
	};
	const answerHandoverRequest = async (accept: boolean) => {
		if (!sessionId || !handoverRequest) return;
		const body = await sendAnswer<{ line: string; inventory: Inventory }>(route('worlds.sessions.handover-requests.answer', { world: worldId, session: sessionId, handoverRequest: handoverRequest.id }), accept);
		if (body) onInventory(body.inventory);
		setHandoverRequest(null);
	};
	const answerQuestOffer = async (accept: boolean) => {
		if (!sessionId || !questOffer) return;
		const body = await sendAnswer<{ line: string; run: SessionQuestRun }>(route('worlds.sessions.quest-offers.answer', { world: worldId, session: sessionId, offer: questOffer.id }), accept);
		if (body) onQuestRun(body.run);
		dismissQuestOffer();
	};

	return {
		resident, open, openWithLine, close, isWalkingAway, actionSender, isAnswering,
		openingLine: openingLine?.residentId === resident?.id ? openingLine : null,
		handoverRequest, setHandoverRequest, answerHandoverRequest,
		questOffer, setQuestOffer, answerQuestOffer,
		isQuestOfferOpen, openQuestOffer: () => setIsQuestOfferOpen(true),
	};
}
