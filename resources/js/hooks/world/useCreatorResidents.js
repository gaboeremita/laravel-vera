import { useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { executeAction } from '../../components/world/residents/residentActions.js';
import { busyOthers } from '../../components/world/residents/busyResidents.js';
import { homeState } from '../../components/world/residents/residentHome.js';
import { zoneAt } from '../../components/world/navigation/worldLocation.js';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.js';

const SUMMON_SIDE_METERS = 1;

const standingState = (regionId, position, facing) => ({ regionId, position, rotation: { y: facing }, spotId: null, activityId: null, posture: 'standing', exitPosition: null });

/**
 * The creator's commands over the residents: where they are, what they do
 * and who they talk to. Each one is sent to the server, shown in the world,
 * and answered by the resident in their own words.
 */
export default function useCreatorResidents({ worldId, sessionId, world, live, talks, chat, creator, setResidentState, setFrozen, addToast }) {
	const { playerView, playerState, residentPositions, residentCommands, occupiedSpots, navigation, getFollowTarget, getResidentPosition } = live;
	const regionId = world?.regionId ?? null;
	const layout = world?.layout;
	const [menu, setMenu] = useState(null);
	const [movingResident, setMovingResident] = useState(null);
	const [arrivals, setArrivals] = useState([]);
	const walking = useRef(new Set());
	const talkingTo = useRef(new Map());

	const { hold, letGo } = talks;
	const movingResidentId = movingResident?.id ?? null;
	useEffect(() => {
		if (movingResidentId === null) return undefined;
		hold(movingResidentId);
		return () => letGo(movingResidentId);
	}, [movingResidentId, hold, letGo]);

	const placeAt = (position) => ({ regionId, zoneName: position && layout ? zoneAt(layout, position)?.name ?? null : null });
	const placeOf = (resident) => placeAt(residentPositions.current.get(resident.id));

	const sayReaction = async (resident, kind, { from = null, pose = null, toZoneId = null } = {}) => {
		if (from && !from.regionId) return;
		try {
			const { line, expression } = await readJson(await api.post(creator.route('residents.reaction', { resident: resident.id }), { kind, fromRegionId: from?.regionId ?? null, fromZoneName: from?.zoneName ?? null, poseName: pose?.name ?? null, posture: pose?.posture ?? null, toZoneId }));
			if (!line || !residentCommands.current.has(resident.id)) return;
			if (kind === 'summoned' || kind === 'followed') talks.inviteUser(resident);
			await talks.speak(resident.id, line, kind === 'posed' || kind === 'walked' ? null : expression?.pose ?? null, { toUser: true });
		} catch (error) {
			console.error(`[useCreatorResidents] ${resident.assistant.name} could not react to what the creator did`, error);
			addToast(`${resident.assistant.name} couldn't react to what you did (${error.message})`, 'error');
		}
	};
	/** Has a resident say something about what the creator just did to them, without waiting for it. */
	const react = (resident, kind, details) => { void sayReaction(resident, kind, details); };

	const interrupt = (resident) => {
		if (chat.resident?.id === resident.id) chat.close();
		talks.stopConversationOf(resident.id);
	};
	const hasBody = (resident) => {
		if (residentCommands.current.has(resident.id)) return true;
		addToast(`${resident.assistant.name} has no body loaded to move`, 'error');
		return false;
	};
	const showArrival = (resident, position, facing) => {
		residentCommands.current.get(resident.id)?.teleport(position, facing);
		setArrivals((current) => [...current, { key: `${resident.id}-${Date.now()}`, residentId: resident.id }]);
	};

	const summon = async (resident, from) => {
		const view = playerView.current;
		const foot = playerState.current?.footPosition;
		if (!view || !foot) return false;
		const side = { x: foot.x + Math.cos(view.yaw) * SUMMON_SIDE_METERS, y: foot.y, z: foot.z - Math.sin(view.yaw) * SUMMON_SIDE_METERS };
		const { x, y, z } = navigation.current?.standingPointNear(side) ?? side;
		const position = { x, y, z };
		const facing = Math.atan2(foot.x - x, foot.z - z);
		interrupt(resident);
		if (!await creator.run(`summoned ${resident.assistant.name}`, () => api.post(creator.route('residents.summon', { resident: resident.id }), { position, facing }))) return false;
		const origin = from ?? placeOf(resident);
		setResidentState(resident.id, standingState(regionId, position, facing));
		showArrival(resident, position, facing);
		react(resident, 'summoned', { from: origin });
		return true;
	};

	const send = async (resident, toRegionId, zoneId, from) => {
		const origin = from ?? placeOf(resident);
		const isHere = toRegionId === regionId;
		const position = isHere ? zoneLanding(layout, zoneId, navigation.current) : null;
		if (isHere && !position) {
			addToast('This zone has nowhere to stand', 'error');
			return false;
		}
		interrupt(resident);
		const arrival = await creator.run(`sent ${resident.assistant.name} to another zone`, () => api.post(creator.route('residents.send', { resident: resident.id }), { regionId: toRegionId, zoneId, position }));
		if (!arrival) return false;
		setResidentState(resident.id, standingState(arrival.regionId, arrival.position, 0));
		if (isHere) showArrival(resident, arrival.position, 0);
		react(resident, 'sent', { from: origin });
		return true;
	};

	const sendHome = async (resident, from) => {
		const origin = from ?? placeOf(resident);
		interrupt(resident);
		if (!await creator.run(`sent ${resident.assistant.name} home`, () => api.delete(creator.route('residents.state.destroy', { resident: resident.id })))) return false;
		setResidentState(resident.id, null);
		if (resident.regionId === regionId) {
			const home = homeState(resident, layout) ?? resident;
			if (home.position) showArrival(resident, home.position, home.rotation?.y ?? 0);
		}
		react(resident, 'sent_home', { from: origin });
		return true;
	};

	const freeze = async (resident, frozen) => {
		if (frozen) void residentCommands.current.get(resident.id)?.stop();
		if (!await creator.run(`${frozen ? 'froze' : 'unfroze'} ${resident.assistant.name}`, () => api.put(creator.route('residents.frozen.update', { resident: resident.id }), { frozen }))) return false;
		setFrozen(resident.id, frozen);
		react(resident, frozen ? 'frozen' : 'unfrozen');
		return true;
	};

	const noteUrge = async (resident, other) => {
		try {
			await readJson(await api.post(route('worlds.sessions.residents.observations.store', { world: worldId, session: sessionId, resident: resident.id }), { line: `*Something moves me to go talk to ${other.assistant.name}*` }));
		} catch (error) {
			console.error(`[useCreatorResidents] could not note that ${resident.assistant.name} went to talk to ${other.assistant.name}`, error);
			addToast(`Could not note that ${resident.assistant.name} went to talk to ${other.assistant.name} (${error.message})`, 'error');
		}
	};

	const talkTo = async (resident, other) => {
		const commands = residentCommands.current.get(resident.id);
		if (!commands || talkingTo.current.has(resident.id)) return;
		if (!talks.claim(resident.id, other.id)) {
			addToast(`${other.assistant.name} is busy`, 'error');
			return;
		}
		talkingTo.current.set(resident.id, other.assistant.name);
		talks.think(resident.id, `Going to talk to ${other.assistant.name}…`);
		void noteUrge(resident, other);
		talks.stopConversationOf(resident.id);
		await commands.stop();
		const opening = creator.run(`sent ${resident.assistant.name} to talk to ${other.assistant.name}`, () => api.post(creator.route('residents.opening', { resident: resident.id }), { with: other.id }));
		let openingFailed = false;
		const result = await executeAction({ verb: 'talk_to', target: other.id }, {
			commands,
			layout,
			getFollowTarget,
			getResidentPosition,
			onSpeak: async (action) => {
				const said = await opening;
				openingFailed = !said;
				return said ? talks.speakTo(resident.id, { ...action, line: said.line, expression: said.expression }) : false;
			},
			claimTarget: (target) => talks.claim(resident.id, target),
			releaseTarget: (target) => talks.release(resident.id, target),
			fromUser: true,
			residentId: resident.id,
			occupiedSpots: occupiedSpots.current,
		});
		talkingTo.current.delete(resident.id);
		if (result.outcome !== 'completed') talks.think(resident.id, null);
		if (result.outcome === 'failed' && !openingFailed) addToast(`${resident.assistant.name} couldn't talk to ${other.assistant.name}: ${result.reason}`, 'error');
	};

	const walkTo = async (resident, zone) => {
		if (!hasBody(resident) || walking.current.has(resident.id) || talkingTo.current.has(resident.id)) return;
		const commands = residentCommands.current.get(resident.id);
		walking.current.add(resident.id);
		hold(resident.id);
		const from = placeOf(resident);
		interrupt(resident);
		await commands.stop();
		creator.addLogLine(`sent ${resident.assistant.name} walking to ${zone.name}`);
		talks.think(resident.id, `Going to ${zone.name}…`);
		react(resident, 'walked', { from, toZoneId: zone.id });
		const result = await executeAction({ verb: 'go_to', target: zone.id }, { commands, layout, getFollowTarget, fromUser: true, residentId: resident.id, occupiedSpots: occupiedSpots.current });
		walking.current.delete(resident.id);
		letGo(resident.id);
		talks.think(resident.id, null);
		if (result.outcome === 'failed') addToast(`${resident.assistant.name} couldn't go to ${zone.name}: ${result.reason}`, 'error');
	};

	const strikePose = (resident, pose) => {
		addToast(`${resident.assistant.name} plays ${pose.name} (${pose.posture})`, 'info');
		void residentCommands.current.get(resident.id)?.pose(pose.name, pose.posture);
		react(resident, 'posed', { pose: { name: pose.name, posture: pose.posture ?? 'standing' } });
	};

	const loadConversations = async (resident) => {
		const conversations = await readJson(await api.get(route('conversations.index', { assistant: resident.assistant.id })));
		return conversations
			.filter((conversation) => conversation.world_session_id === null || conversation.world_session_id === Number(sessionId))
			.map((conversation) => ({ id: conversation.id, title: conversation.title, updatedAt: conversation.updated_at, current: conversation.world_session_id !== null }));
	};
	const switchConversation = (resident, conversationId) => creator.run(
		`switched to another conversation with ${resident.assistant.name}`,
		() => api.put(creator.route('residents.conversation.update', { resident: resident.id }), { conversationId }),
	);

	/** Hands a resident to the cursor; they count as busy until they are put down. */
	const startMoving = (resident) => {
		if (!hasBody(resident)) return;
		interrupt(resident);
		setMovingResident(resident);
	};
	const stopMoving = () => setMovingResident(null);
	const placeMovingResident = async ({ x, y, z }, origin) => {
		const resident = movingResident;
		const position = { x, y, z };
		stopMoving();
		if (!await creator.run(`moved ${resident.assistant.name}`, () => api.post(creator.route('residents.summon', { resident: resident.id }), { position, facing: origin.facing }))) {
			residentCommands.current.get(resident.id)?.teleport(origin.position, origin.facing);
			return;
		}
		setResidentState(resident.id, standingState(regionId, position, origin.facing));
		react(resident, 'moved', { from: placeAt(origin.position) });
	};

	/** Opens the menu over a clicked resident, with who cannot be talked to as things are now. */
	const openMenu = (residentId, point) => setMenu({
		residentId,
		point,
		busyWith: busyOthers(talks.getBusyResidents(), residentId),
		goingToTalkTo: talkingTo.current.get(residentId) ?? null,
	});

	return {
		menu, openMenu, closeMenu: () => setMenu(null),
		movingResident, startMoving, stopMoving, placeMovingResident,
		arrivals, finishArrival: (key) => setArrivals((current) => current.filter((arrival) => arrival.key !== key)),
		summon, send, sendHome, freeze, talkTo, walkTo, strikePose, loadConversations, switchConversation,
		placeOf, react,
	};
}
