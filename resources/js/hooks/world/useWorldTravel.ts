import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { CurrentWorld, Passage, Point, Region } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { CreatorMenuState } from './useCreatorMenu.ts';
import type { CreatorResidents } from './useCreatorResidents.ts';
import type { RegionArrival } from './useCurrentWorld.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentChat } from './useResidentChat.ts';
import type { WorldSaving } from './useWorldSaving.ts';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

const LANDING_POLL_MS = 200;

/** Where the server put the player. `landInZone` is a zone it leaves to the player's side to find a standing place in. */
interface TravelArrival extends RegionArrival {
	landInZone?: string | null;
}

/** Where the Creator menu sends the player: a zone, a passage, or the world's spawn. */
export interface TravelDestination {
	regionId?: number | null;
	zoneId?: string | null;
	passageId?: string | null;
	spawn?: boolean;
}

interface WorldTravelOptions {
	worldId: number | string;
	sessionId: number | string | null;
	world: CurrentWorld | null;
	region: Region | null;
	isReady: boolean;
	live: LiveWorld;
	saving: WorldSaving;
	chat: ResidentChat;
	creator: CreatorMenuState;
	creatorResidents: CreatorResidents;
	enterRegion: (arrival: RegionArrival, onLeave: () => void) => Promise<void>;
	onLeaveRegion: () => void;
}

interface WorldTravel {
	pendingPassage: { id: string; toRegionName: string } | null;
	requestPassage: (passage: Passage) => void;
	confirmPassage: () => Promise<void>;
	cancelPassage: () => void;
	goTo: (destination: TravelDestination) => Promise<boolean>;
	/** Changes each time the player arrives somewhere, to flash the screen; null until then. */
	flashKey: number | null;
}

/**
 * Takes the player to other places: through a passage, once they confirm it,
 * and anywhere the Creator menu sends them. Residents who follow the player
 * come along.
 */
export default function useWorldTravel({ worldId, sessionId, world, region, isReady, live, saving, chat, creator, creatorResidents, enterRegion, onLeaveRegion }: WorldTravelOptions): WorldTravel {
	const dispatch = useAppDispatch();
	const { playerCommands, navigation, getFollowerIds, forgetRegion } = live;
	const { setPlayerPosition, savePlayer, saveResidents } = saving;
	const layout = world?.layout;
	const [pendingPassage, setPendingPassage] = useState<WorldTravel['pendingPassage']>(null);
	const [flashKey, setFlashKey] = useState<number | null>(null);
	const isTraveling = useRef(false);
	const pendingZoneId = useRef<string | null>(null);

	const flashArrival = useCallback(() => setFlashKey(Date.now()), []);
	const landPlayer = useCallback((position: Point, facing: number | null = null) => {
		playerCommands.current?.teleport(position, facing);
		setPlayerPosition({ x: position.x, y: position.y, z: position.z });
		void savePlayer();
		flashArrival();
	}, [playerCommands, setPlayerPosition, savePlayer, flashArrival]);
	const landInZone = useCallback((zoneId: string) => {
		const point = zoneLanding(layout, zoneId, navigation.current);
		if (point) landPlayer(point);
		else dispatch(toastShown('This zone has nowhere to stand', 'error'));
		return point !== null;
	}, [layout, navigation, landPlayer, dispatch]);

	/** Asks the server to move the player and everyone following them, and enters the region it answers with. */
	const travel = async (requestArrival: (followerIds: number[]) => Promise<TravelArrival | false>) => {
		isTraveling.current = true;
		chat.close();
		try {
			const followerIds = getFollowerIds();
			await saveResidents();
			setPlayerPosition(null);
			const arrival = await requestArrival(followerIds);
			if (!arrival) return false;
			pendingZoneId.current = arrival.landInZone ?? null;
			await enterRegion(arrival, () => {
				forgetRegion();
				onLeaveRegion();
			});
			return true;
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Unable to go there'), 'error'));
			return false;
		} finally {
			isTraveling.current = false;
		}
	};

	const requestPassage = (passage: Passage) => {
		const link = (region?.links ?? []).find((candidate) => candidate.passageId === passage.id);
		if (!link || isTraveling.current || !sessionId) return;
		setPendingPassage({ id: passage.id, toRegionName: link.targetRegionName });
	};
	const confirmPassage = async () => {
		if (isTraveling.current || !sessionId || !region || !pendingPassage) return;
		await travel(async (followerIds) => readJson<TravelArrival>(await api.post(route('worlds.sessions.travel', { world: worldId, session: sessionId }), { regionId: region.id, passageId: pendingPassage.id, followerIds })));
		setPendingPassage(null);
	};

	const goWithinRegion = ({ zoneId, passageId }: Pick<TravelDestination, 'zoneId' | 'passageId'>) => {
		if (zoneId) {
			if (!landInZone(zoneId)) return false;
		} else {
			const passage = layout?.passages.find((candidate) => candidate.id === passageId);
			if (!passage) return false;
			landPlayer(passage.arrival, passage.facing);
		}
		creator.addLogLine(`went to ${zoneId ? layout?.zones.find((zone) => zone.id === zoneId)?.name ?? zoneId : 'a passage'}`);
		creator.close();
		return true;
	};
	const goTo = async ({ regionId, zoneId = null, passageId = null, spawn = false }: TravelDestination) => {
		if (!sessionId || isTraveling.current) return false;
		if (!spawn && regionId === region?.id) return goWithinRegion({ zoneId, passageId });
		const followerIds = getFollowerIds();
		const followers = (world?.residents ?? []).filter((resident) => followerIds.includes(resident.id)).map((resident) => ({ resident, from: creatorResidents.placeOf(resident) }));
		const hasArrived = await travel(async (ids) => {
			const arrival = await creator.run<TravelArrival>(spawn ? 'went to the world spawn' : 'went to another region', () => api.post(creator.route('travel'), { ...(spawn ? { spawn } : { regionId, zoneId, passageId }), followerIds: ids }));
			if (arrival) creator.close();
			return arrival;
		});
		if (!hasArrived) return false;
		if (!pendingZoneId.current) flashArrival();
		followers.forEach(({ resident, from }) => creatorResidents.react(resident, 'followed', { from }));
		return true;
	};

	useEffect(() => {
		if (!isReady || !pendingZoneId.current) return undefined;
		const interval = setInterval(() => {
			if (!navigation.current?.isComplete) return;
			clearInterval(interval);
			if (pendingZoneId.current) landInZone(pendingZoneId.current);
			pendingZoneId.current = null;
		}, LANDING_POLL_MS);
		return () => clearInterval(interval);
	}, [isReady, navigation, landInZone]);

	return { pendingPassage, requestPassage, confirmPassage, cancelPassage: () => setPendingPassage(null), goTo, flashKey };
}
