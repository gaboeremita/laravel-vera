import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { CONVERSATION_END_DISTANCE, conversationRangeState } from '../../components/world/residents/conversationRange.js';

/**
 * Who the user is chatting with, and what that resident has put to them: a
 * request for credits or items, or a quest. The user's answer goes to the
 * server, and `actionSender` then says it in the chat. Walking too far away
 * ends the chat.
 */
export default function useResidentChat({ worldId, sessionId, live, addToast, onOpen, onInventory, onQuestRun }) {
	const { playerState, residentPositions } = live;
	const [resident, setResident] = useState(null);
	const [openingLine, setOpeningLine] = useState(null);
	const [isWalkingAway, setIsWalkingAway] = useState(false);
	const [handoverRequest, setHandoverRequest] = useState(null);
	const [questOffer, setQuestOffer] = useState(null);
	const [isQuestOfferOpen, setIsQuestOfferOpen] = useState(false);
	const [isAnswering, setIsAnswering] = useState(false);
	const actionSender = useRef(null);

	const open = useCallback((nextResident) => {
		if (!sessionId) {
			addToast(`Open a session of this world to talk with ${nextResident.assistant.name}`, 'error');
			return;
		}
		setResident(nextResident);
		onOpen();
	}, [sessionId, addToast, onOpen]);

	/** Opens the chat with a line the user says first. */
	const openWithLine = useCallback((nextResident, text) => {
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
		let frame = null;
		const checkRange = () => {
			const foot = playerState.current?.footPosition;
			const position = residentPositions.current.get(resident.id);
			if (foot && position) {
				const range = conversationRangeState(Math.hypot(foot.x - position.x, foot.z - position.z));
				if (range === 'ended') {
					addToast(`${resident.assistant.name} is out of talking range (more than ${CONVERSATION_END_DISTANCE} m away)`, 'info');
					close();
					return;
				}
				setIsWalkingAway(range === 'warning');
			}
			frame = requestAnimationFrame(checkRange);
		};
		frame = requestAnimationFrame(checkRange);
		return () => cancelAnimationFrame(frame);
	}, [resident, playerState, residentPositions, close, addToast]);

	const sendAnswer = async (url, accept) => {
		setIsAnswering(true);
		try {
			const body = await readJson(await api.post(url, { accept }));
			actionSender.current?.(body.line);
			return body;
		} catch (error) {
			addToast(error.message || 'Unable to send your answer', 'error');
			return null;
		} finally {
			setIsAnswering(false);
		}
	};
	const answerHandoverRequest = async (accept) => {
		const body = await sendAnswer(route('worlds.sessions.handover-requests.answer', { world: worldId, session: sessionId, handoverRequest: handoverRequest.id }), accept);
		if (body) onInventory(body.inventory);
		setHandoverRequest(null);
	};
	const answerQuestOffer = async (accept) => {
		const body = await sendAnswer(route('worlds.sessions.quest-offers.answer', { world: worldId, session: sessionId, offer: questOffer.id }), accept);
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
