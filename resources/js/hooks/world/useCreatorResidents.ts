import { useEffect, useRef, useState } from 'react';
import type { CurrentWorld, Point, Resident, ResidentPose, ResidentState, Zone } from '../../types/world.ts';
import type { CreatorMenuState } from './useCreatorMenu.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentChat } from './useResidentChat.ts';
import type { ResidentTalks } from './useResidentTalks.ts';
import type { ResidentCommands } from '../../components/world/residents/residentActions.ts';
import { executeAction } from '../../components/world/residents/residentActions.ts';
import { busyOthers } from '../../components/world/residents/busyResidents.ts';
import { homeState } from '../../components/world/residents/residentHome.ts';
import { zoneAt } from '../../components/world/navigation/worldLocation.ts';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';
import { creatorApi } from '../../store/world/creator.ts';
import type { CreatorMove } from '../../store/world/creator.ts';
import { residentConversationsApi } from '../../store/world/residentConversations.ts';
import type { SessionIds } from '../../store/world/sessions.ts';
import { residentPlaced } from '../../store/world/visits.ts';

const SUMMON_SIDE_METERS = 1;
const { endpoints } = creatorApi;
const { writeReaction } = endpoints;

/** Where a resident was before the creator moved them. */
export interface ResidentPlace {
	regionId: number | null;
	zoneName: string | null;
}

type StruckPose = Pick<ResidentPose, 'name' | 'posture'>;

interface MoveDetails {
	from?: ResidentPlace | null;
	pose?: StruckPose | null;
	toZoneId?: string | null;
}

/** Where somebody stood, to put them back there. */
export interface StandingPlace {
	position: Point;
	facing: number;
}

export interface ScreenPoint {
	x: number;
	y: number;
}

/** The menu over a clicked resident, with who couldn't be talked to when it opened. */
export interface ResidentMenu {
	residentId: number;
	point: ScreenPoint;
	busyWith: Map<number, number>;
	goingToTalkTo: string | null;
}

export interface ResidentArrival {
	key: string;
	residentId: number;
}

interface CreatorResidentsOptions {
	sessionIds: SessionIds | null;
	world: CurrentWorld | null;
	live: LiveWorld;
	talks: ResidentTalks;
	chat: ResidentChat;
	creator: CreatorMenuState;
}

export interface CreatorResidents {
	menu: ResidentMenu | null;
	/** Opens the menu over a clicked resident, with who cannot be talked to as things are now. */
	openMenu: (residentId: number, point: ScreenPoint) => void;
	closeMenu: () => void;
	movingResident: Resident | null;
	/** Hands a resident to the cursor; they count as busy until they are put down. */
	startMoving: (resident: Resident) => void;
	stopMoving: () => void;
	placeMovingResident: (position: Point, origin: StandingPlace) => Promise<void>;
	arrivals: ResidentArrival[];
	finishArrival: (key: string) => void;
	summon: (resident: Resident, from?: ResidentPlace) => Promise<boolean>;
	send: (resident: Resident, toRegionId: number, zoneId: string, from?: ResidentPlace) => Promise<boolean>;
	sendHome: (resident: Resident, from?: ResidentPlace) => Promise<boolean>;
	freeze: (resident: Resident, frozen: boolean) => Promise<boolean>;
	talkTo: (resident: Resident, other: Resident) => Promise<void>;
	walkTo: (resident: Resident, zone: Zone) => Promise<void>;
	strikePose: (resident: Resident, pose: StruckPose) => void;
	switchConversation: (resident: Resident, conversationId: number) => Promise<unknown>;
	placeOf: (resident: Resident) => ResidentPlace;
	/** Has a resident say something about what the creator just did to them, without waiting for it. */
	react: (resident: Resident, kind: CreatorMove['kind'], details?: MoveDetails) => void;
}

const standingState = (regionId: number | null, position: Point, facing: number): ResidentState => ({ regionId, position, rotation: { y: facing }, spotId: null, activityId: null, posture: 'standing', exitPosition: null });

/**
 * The creator's commands over the residents: where they are, what they do
 * and who they talk to. Each one is sent to the server, shown in the world,
 * and answered by the resident in their own words.
 */
export default function useCreatorResidents({ sessionIds, world, live, talks, chat, creator }: CreatorResidentsOptions): CreatorResidents {
	const dispatch = useAppDispatch();
	const { playerView, playerState, residentPositions, residentCommands, occupiedSpots, navigation, getFollowTarget, getResidentPosition } = live;
	const regionId = world?.regionId ?? null;
	const layout = world?.layout;
	const [menu, setMenu] = useState<ResidentMenu | null>(null);
	const [movingResident, setMovingResident] = useState<Resident | null>(null);
	const [arrivals, setArrivals] = useState<ResidentArrival[]>([]);
	const walking = useRef(new Set<number>());
	const talkingTo = useRef(new Map<number, string>());

	const { hold, letGo } = talks;
	const movingResidentId = movingResident?.id ?? null;
	useEffect(() => {
		if (movingResidentId === null) return undefined;
		hold(movingResidentId);
		return () => letGo(movingResidentId);
	}, [movingResidentId, hold, letGo]);

	const placeAt = (position: Point | undefined): ResidentPlace => ({ regionId, zoneName: position && layout ? zoneAt(layout, position)?.name ?? null : null });
	const placeOf = (resident: Resident) => placeAt(residentPositions.current.get(resident.id));

	const sayReaction = async (resident: Resident, kind: CreatorMove['kind'], { from = null, pose = null, toZoneId = null }: MoveDetails = {}) => {
		if (from && !from.regionId) return;
		if (!sessionIds) return;
		const move = { kind, fromRegionId: from?.regionId ?? null, fromZoneName: from?.zoneName ?? null, poseName: pose?.name ?? null, posture: pose?.posture ?? null, toZoneId };
		const { data: reaction } = await dispatch(writeReaction.initiate({ ...sessionIds, residentId: resident.id, residentName: resident.assistant.name, move }, { track: false }));
		if (!reaction?.line || !residentCommands.current.has(resident.id)) return;
		if (kind === 'summoned' || kind === 'followed') talks.inviteUser(resident);
		await talks.speak(resident.id, reaction.line, kind === 'posed' || kind === 'walked' ? null : reaction.expression?.pose ?? null, { toUser: true });
	};
	const react = (resident: Resident, kind: CreatorMove['kind'], details?: MoveDetails) => { void sayReaction(resident, kind, details); };

	const place = (resident: Resident, state: ResidentState | null) => { if (sessionIds) dispatch(residentPlaced(sessionIds, resident.id, state)); };
	const interrupt = (resident: Resident) => {
		if (chat.resident?.id === resident.id) chat.close();
		talks.stopConversationOf(resident.id);
	};
	const commandsOf = (resident: Resident): ResidentCommands | null => {
		const commands = residentCommands.current.get(resident.id);
		if (!commands) dispatch(toastShown(`${resident.assistant.name} has no body loaded to move`, 'error'));
		return commands ?? null;
	};
	const showArrival = (resident: Resident, position: Point, facing: number) => {
		residentCommands.current.get(resident.id)?.teleport(position, facing);
		setArrivals((current) => [...current, { key: `${resident.id}-${Date.now()}`, residentId: resident.id }]);
	};

	const summon = async (resident: Resident, from?: ResidentPlace) => {
		const view = playerView.current;
		const foot = playerState.current?.footPosition;
		if (!view || !foot) return false;
		const side = { x: foot.x + Math.cos(view.yaw) * SUMMON_SIDE_METERS, y: foot.y, z: foot.z - Math.sin(view.yaw) * SUMMON_SIDE_METERS };
		const { x, y, z } = navigation.current?.standingPointNear(side) ?? side;
		const position = { x, y, z };
		const facing = Math.atan2(foot.x - x, foot.z - z);
		interrupt(resident);
		if (!await creator.run(`summoned ${resident.assistant.name}`, (change) => dispatch(endpoints.summonResident.initiate({ ...change, residentId: resident.id, position, facing }, { track: false })))) return false;
		const origin = from ?? placeOf(resident);
		place(resident, standingState(regionId, position, facing));
		showArrival(resident, position, facing);
		react(resident, 'summoned', { from: origin });
		return true;
	};

	const send = async (resident: Resident, toRegionId: number, zoneId: string, from?: ResidentPlace) => {
		const origin = from ?? placeOf(resident);
		const isHere = toRegionId === regionId;
		const position = isHere ? zoneLanding(layout, zoneId, navigation.current) : null;
		if (isHere && !position) {
			dispatch(toastShown('This zone has nowhere to stand', 'error'));
			return false;
		}
		interrupt(resident);
		const arrival = await creator.run(`sent ${resident.assistant.name} to another zone`, (change) => dispatch(endpoints.sendResident.initiate({ ...change, residentId: resident.id, regionId: toRegionId, zoneId, position }, { track: false })));
		if (!arrival) return false;
		place(resident, standingState(arrival.regionId, arrival.position, 0));
		if (isHere) showArrival(resident, arrival.position, 0);
		react(resident, 'sent', { from: origin });
		return true;
	};

	const sendHome = async (resident: Resident, from?: ResidentPlace) => {
		const origin = from ?? placeOf(resident);
		interrupt(resident);
		if (!await creator.run(`sent ${resident.assistant.name} home`, (change) => dispatch(endpoints.sendResidentHome.initiate({ ...change, residentId: resident.id }, { track: false })))) return false;
		place(resident, null);
		if (resident.regionId === regionId) {
			const home = homeState(resident, layout) ?? resident;
			if (home.position) showArrival(resident, home.position, home.rotation?.y ?? 0);
		}
		react(resident, 'sent_home', { from: origin });
		return true;
	};

	const freeze = async (resident: Resident, frozen: boolean) => {
		if (frozen) void residentCommands.current.get(resident.id)?.stop();
		if (!await creator.run(`${frozen ? 'froze' : 'unfroze'} ${resident.assistant.name}`, (change) => dispatch(endpoints.freezeResident.initiate({ ...change, residentId: resident.id, frozen }, { track: false })))) return false;
		react(resident, frozen ? 'frozen' : 'unfrozen');
		return true;
	};

	const noteUrge = (resident: Resident, other: Resident) => {
		if (!sessionIds) return;
		void dispatch(residentConversationsApi.endpoints.addObservation.initiate({
			...sessionIds,
			residentId: resident.id,
			line: `*Something moves me to go talk to ${other.assistant.name}*`,
			what: `Could not note that ${resident.assistant.name} went to talk to ${other.assistant.name}`,
		}, { track: false }));
	};

	const talkTo = async (resident: Resident, other: Resident) => {
		const commands = residentCommands.current.get(resident.id);
		if (!commands || talkingTo.current.has(resident.id)) return;
		if (!talks.claim(resident.id, other.id)) {
			dispatch(toastShown(`${other.assistant.name} is busy`, 'error'));
			return;
		}
		talkingTo.current.set(resident.id, other.assistant.name);
		talks.think(resident.id, `Going to talk to ${other.assistant.name}…`);
		noteUrge(resident, other);
		talks.stopConversationOf(resident.id);
		await commands.stop();
		const opening = creator.run(`sent ${resident.assistant.name} to talk to ${other.assistant.name}`, (change) => dispatch(endpoints.writeOpening.initiate({ ...change, residentId: resident.id, otherId: other.id }, { track: false })));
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
		if (result.outcome === 'failed' && !openingFailed) dispatch(toastShown(`${resident.assistant.name} couldn't talk to ${other.assistant.name}: ${result.reason}`, 'error'));
	};

	const walkTo = async (resident: Resident, zone: Zone) => {
		const commands = commandsOf(resident);
		if (!commands || walking.current.has(resident.id) || talkingTo.current.has(resident.id)) return;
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
		if (result.outcome === 'failed') dispatch(toastShown(`${resident.assistant.name} couldn't go to ${zone.name}: ${result.reason}`, 'error'));
	};

	const strikePose = (resident: Resident, pose: StruckPose) => {
		dispatch(toastShown(`${resident.assistant.name} plays ${pose.name} (${pose.posture})`, 'info'));
		void residentCommands.current.get(resident.id)?.pose(pose.name, pose.posture);
		react(resident, 'posed', { pose: { name: pose.name, posture: pose.posture } });
	};

	const switchConversation = (resident: Resident, conversationId: number) => creator.run(
		`switched to another conversation with ${resident.assistant.name}`,
		(change) => dispatch(endpoints.switchConversation.initiate({ ...change, residentId: resident.id, conversationId }, { track: false })),
	);

	const startMoving = (resident: Resident) => {
		if (!commandsOf(resident)) return;
		interrupt(resident);
		setMovingResident(resident);
	};
	const stopMoving = () => setMovingResident(null);
	const placeMovingResident = async ({ x, y, z }: Point, origin: StandingPlace) => {
		const resident = movingResident;
		if (!resident) return;
		const position = { x, y, z };
		stopMoving();
		if (!await creator.run(`moved ${resident.assistant.name}`, (change) => dispatch(endpoints.summonResident.initiate({ ...change, residentId: resident.id, position, facing: origin.facing }, { track: false })))) {
			residentCommands.current.get(resident.id)?.teleport(origin.position, origin.facing);
			return;
		}
		place(resident, standingState(regionId, position, origin.facing));
		react(resident, 'moved', { from: placeAt(origin.position) });
	};

	const openMenu = (residentId: number, point: ScreenPoint) => setMenu({
		residentId,
		point,
		busyWith: busyOthers(talks.getBusyResidents(), residentId),
		goingToTalkTo: talkingTo.current.get(residentId) ?? null,
	});

	return {
		menu, openMenu, closeMenu: () => setMenu(null),
		movingResident, startMoving, stopMoving, placeMovingResident,
		arrivals, finishArrival: (key: string) => setArrivals((current) => current.filter((arrival) => arrival.key !== key)),
		summon, send, sendHome, freeze, talkTo, walkTo, strikePose, switchConversation,
		placeOf, react,
	};
}
