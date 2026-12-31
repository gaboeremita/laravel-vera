import { useCallback, useEffect, useRef, useState } from 'react';
import type { CurrentWorld, Passage, Point, Region } from '../../types/world.ts';
import type { CreatorMenuState } from './useCreatorMenu.ts';
import type { CreatorResidents } from './useCreatorResidents.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentChat } from './useResidentChat.ts';
import type { WorldSaving } from './useWorldSaving.ts';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';
import { creatorApi } from '../../store/world/creator.ts';
import type { TravelDestination } from '../../store/world/creator.ts';
import { useTravelThroughPassageMutation } from '../../store/world/sessions.ts';
import type { SessionIds, TravelArrival } from '../../store/world/sessions.ts';
import { failedTripChecked, regionEntered } from '../../store/world/visits.ts';

const LANDING_POLL_MS = 200;

interface WorldTravelOptions {
	sessionIds: SessionIds | null;
	world: CurrentWorld | null;
	region: Region | null;
	isReady: boolean;
	live: LiveWorld;
	saving: WorldSaving;
	chat: ResidentChat;
	creator: CreatorMenuState;
	creatorResidents: CreatorResidents;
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
export default function useWorldTravel({ sessionIds, world, region, isReady, live, saving, chat, creator, creatorResidents, onLeaveRegion }: WorldTravelOptions): WorldTravel {
	const dispatch = useAppDispatch();
	const { playerCommands, navigation, getFollowerIds, forgetRegion } = live;
	const { setPlayerPosition, savePlayer, saveResidents } = saving;
	const layout = world?.layout;
	const [travelThroughPassage] = useTravelThroughPassageMutation();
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
	const travel = async (ids: SessionIds, requestArrival: (followerIds: number[]) => Promise<TravelArrival | false | undefined>) => {
		isTraveling.current = true;
		chat.close();
		try {
			const followerIds = getFollowerIds();
			await saveResidents();
			setPlayerPosition(null);
			const leaveRegion = () => {
				forgetRegion();
				onLeaveRegion();
				setPlayerPosition(null);
			};
			const arrival = await requestArrival(followerIds);
			if (!arrival) {
				await dispatch(failedTripChecked(ids, leaveRegion));
				return false;
			}
			pendingZoneId.current = arrival.landInZone ?? null;
			return await dispatch(regionEntered(ids, arrival, leaveRegion));
		} finally {
			isTraveling.current = false;
		}
	};

	const requestPassage = (passage: Passage) => {
		const link = (region?.links ?? []).find((candidate) => candidate.passageId === passage.id);
		if (!link || isTraveling.current || !sessionIds) return;
		setPendingPassage({ id: passage.id, toRegionName: link.targetRegionName });
	};
	const confirmPassage = async () => {
		if (isTraveling.current || !sessionIds || !region || !pendingPassage) return;
		await travel(sessionIds, async (followerIds) => (await travelThroughPassage({ ...sessionIds, regionId: region.id, passageId: pendingPassage.id, followerIds })).data);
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
		if (!sessionIds || isTraveling.current) return false;
		if (!spawn && regionId === region?.id) return goWithinRegion({ zoneId, passageId });
		const followerIds = getFollowerIds();
		const followers = (world?.residents ?? []).filter((resident) => followerIds.includes(resident.id)).map((resident) => ({ resident, from: creatorResidents.placeOf(resident) }));
		const destination = spawn ? { spawn } : { regionId, zoneId, passageId };
		const hasArrived = await travel(sessionIds, async (ids) => {
			const arrival = await creator.run(spawn ? 'went to the world spawn' : 'went to another region', (change) => dispatch(creatorApi.endpoints.travelAsCreator.initiate({ ...change, destination, followerIds: ids }, { track: false })));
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
