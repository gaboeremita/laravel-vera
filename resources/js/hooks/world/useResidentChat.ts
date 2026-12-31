import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { QuestOffer } from '../../types/quests.ts';
import type { HandoverRequest, Resident } from '../../types/world.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { CONVERSATION_END_DISTANCE, conversationRangeState } from '../../components/world/residents/conversationRange.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';
import { useAnswerHandoverRequestMutation } from '../../store/world/inventory.ts';
import { useAnswerQuestOfferMutation } from '../../store/world/sessionQuests.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

/** A line the user says as the chat with a resident opens. */
interface OpeningLine {
	key: number;
	residentId: number;
	text: string;
}

interface ResidentChatOptions {
	sessionIds: SessionIds | null;
	live: LiveWorld;
	onOpen: () => void;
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
export default function useResidentChat({ sessionIds, live, onOpen }: ResidentChatOptions): ResidentChat {
	const dispatch = useAppDispatch();
	const { playerState, residentPositions } = live;
	const [resident, setResident] = useState<Resident | null>(null);
	const [openingLine, setOpeningLine] = useState<OpeningLine | null>(null);
	const [isWalkingAway, setIsWalkingAway] = useState(false);
	const [handoverRequest, setHandoverRequest] = useState<HandoverRequest | null>(null);
	const [questOffer, setQuestOffer] = useState<QuestOffer | null>(null);
	const [isQuestOfferOpen, setIsQuestOfferOpen] = useState(false);
	const [sendHandoverAnswer, { isLoading: isAnsweringRequest }] = useAnswerHandoverRequestMutation();
	const [sendOfferAnswer, { isLoading: isAnsweringOffer }] = useAnswerQuestOfferMutation();
	const actionSender = useRef<((line: string) => void) | null>(null);

	const open = useCallback((nextResident: Resident) => {
		if (!sessionIds) {
			dispatch(toastShown(`Open a session of this world to talk with ${nextResident.assistant.name}`, 'error'));
			return;
		}
		setResident(nextResident);
		onOpen();
	}, [sessionIds, dispatch, onOpen]);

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

	const answerHandoverRequest = async (accept: boolean) => {
		if (!sessionIds || !handoverRequest) return;
		const { data: answered } = await sendHandoverAnswer({ ...sessionIds, requestId: handoverRequest.id, accept });
		if (answered) actionSender.current?.(answered.line);
		setHandoverRequest(null);
	};
	const answerQuestOffer = async (accept: boolean) => {
		if (!sessionIds || !questOffer) return;
		const { data: answered } = await sendOfferAnswer({ ...sessionIds, offerId: questOffer.id, accept });
		if (answered) actionSender.current?.(answered.line);
		dismissQuestOffer();
	};

	return {
		resident, open, openWithLine, close, isWalkingAway, actionSender,
		isAnswering: isAnsweringRequest || isAnsweringOffer,
		openingLine: openingLine?.residentId === resident?.id ? openingLine : null,
		handoverRequest, setHandoverRequest, answerHandoverRequest,
		questOffer, setQuestOffer, answerQuestOffer,
		isQuestOfferOpen, openQuestOffer: () => setIsQuestOfferOpen(true),
	};
}
