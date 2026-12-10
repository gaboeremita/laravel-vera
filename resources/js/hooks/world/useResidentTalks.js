import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { createConversationClaims } from '../../components/world/residents/conversationClaims.js';
import { RESIDENT_BUSY } from '../../components/world/residents/residentActions.js';
import { useResidentConversations } from './useResidentConversations.js';

const INVITE_MS = 30000;

/**
 * What the residents say out loud and think, to each other and to the user,
 * and who is busy with whom meanwhile. A resident is busy while they talk
 * with another, while one of the two walks over, and while something else
 * holds them. The user is busy with whoever they chat with, or whoever is on
 * the way to them or waiting for an answer.
 */
export default function useResidentTalks({ enabled, paused, voiceEnabled, worldId, sessionId, residents, live, chatResident, onShimmeringChange, addToast }) {
	const { residentCommands, residentPositions, residentVoices, playerView, getPositions } = live;
	const [claims] = useState(createConversationClaims);
	const [thoughts, setThoughts] = useState({});
	const [speech, setSpeech] = useState({});
	const [invite, setInvite] = useState(null);
	const heldResidents = useRef(new Set());
	const chatResidentId = chatResident?.id ?? null;
	if (invite && invite.residentId === chatResidentId) setInvite(null);

	const think = useCallback((residentId, line) => setThoughts((current) => ({ ...current, [residentId]: line })), []);
	const showSpeech = useCallback((residentId, line) => {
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
		addToast,
	});

	const stopConversationOf = useCallback((residentId) => {
		const conversation = conversationOf(residentId);
		if (conversation) void stopConversation(conversation.id);
	}, [conversationOf, stopConversation]);

	const hold = useCallback((residentId) => { heldResidents.current.add(residentId); }, []);
	const letGo = useCallback((residentId) => { heldResidents.current.delete(residentId); }, []);
	const isBusy = useCallback((residentId) => isInConversation(residentId) || heldResidents.current.has(residentId) || claims.involves(residentId), [isInConversation, claims]);
	const getUserBusyWith = useCallback(() => chatResidentId ?? claims.claimerOf('user'), [chatResidentId, claims]);
	const getBusyResidents = useCallback(() => claims.busyResidents(conversations), [claims, conversations]);

	/** Lets a resident set off to talk to somebody, unless that person is busy. `target` is a resident's id or 'user'. */
	const claim = useCallback((residentId, target) => {
		if (target === 'user') return [null, residentId].includes(chatResidentId) && claims.claim(residentId, target);
		const targetId = Number(target);
		return claims.claimerOf(targetId) === residentId || (!isBusy(targetId) && claims.claim(residentId, targetId));
	}, [chatResidentId, claims, isBusy]);
	const release = useCallback((residentId, target) => claims.release(residentId, target === 'user' ? target : Number(target)), [claims]);

	const inviteUser = useCallback((resident) => setInvite({ residentId: resident.id, name: resident.assistant.name, key: Date.now() }), []);

	/** A resident's line to the user or to another resident: true once it is said, false or the reason when it isn't. */
	const speakTo = useCallback(async (residentId, { target, line, expression = null, pose = null }) => {
		const resident = residents?.find((candidate) => candidate.id === residentId);
		if (!resident) return false;
		const session = { world: worldId, session: sessionId, resident: residentId };
		try {
			if (target === 'user') {
				await readJson(await api.post(route('worlds.sessions.residents.observations.store', session), { line, expression }));
				inviteUser(resident);
				await speak(residentId, line, pose, { toUser: true });
				return true;
			}
			const otherId = Number(target);
			const { conversationId } = await readJson(await api.post(route('worlds.sessions.residents.conversations.store', session), { with: otherId, line, expression }));
			await startConversation({ conversationId, starterId: residentId, otherId, line, pose });
			return true;
		} catch (error) {
			if (error.status === 409) return RESIDENT_BUSY;
			console.error(`[useResidentTalks] ${resident.assistant.name} could not start talking`, error);
			addToast(`${resident.assistant.name} couldn't start talking (${error.message})`, 'error');
			return false;
		}
	}, [residents, worldId, sessionId, speak, inviteUser, startConversation, addToast]);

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
