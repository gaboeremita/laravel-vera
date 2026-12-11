import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.js';

const LANDING_POLL_MS = 200;

/**
 * Takes the player to other places: through a passage, once they confirm it,
 * and anywhere the Creator menu sends them. Residents who follow the player
 * come along.
 */
export default function useWorldTravel({ worldId, sessionId, world, region, isReady, live, saving, chat, creator, creatorResidents, enterRegion, onLeaveRegion, addToast }) {
	const { playerCommands, navigation, getFollowerIds, forgetRegion } = live;
	const { setPlayerPosition, savePlayer, saveResidents } = saving;
	const layout = world?.layout;
	const [pendingPassage, setPendingPassage] = useState(null);
	const [flashKey, setFlashKey] = useState(null);
	const isTraveling = useRef(false);
	const pendingZoneId = useRef(null);

	const flashArrival = useCallback(() => setFlashKey(Date.now()), []);
	const landPlayer = useCallback((position, facing = null) => {
		playerCommands.current?.teleport(position, facing);
		setPlayerPosition({ x: position.x, y: position.y, z: position.z });
		void savePlayer();
		flashArrival();
	}, [playerCommands, setPlayerPosition, savePlayer, flashArrival]);
	const landInZone = useCallback((zoneId) => {
		const point = zoneLanding(layout, zoneId, navigation.current);
		if (point) landPlayer(point);
		else addToast('This zone has nowhere to stand', 'error');
		return point !== null;
	}, [layout, navigation, landPlayer, addToast]);

	/** Asks the server to move the player and everyone following them, and enters the region it answers with. */
	const travel = async (requestArrival) => {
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
			addToast(error.message || 'Unable to go there', 'error');
			return false;
		} finally {
			isTraveling.current = false;
		}
	};

	const requestPassage = (passage) => {
		const link = (region?.links ?? []).find((candidate) => candidate.passageId === passage.id);
		if (!link || isTraveling.current || !sessionId) return;
		setPendingPassage({ id: passage.id, toRegionName: link.targetRegionName });
	};
	const confirmPassage = async () => {
		if (isTraveling.current) return;
		await travel(async (followerIds) => readJson(await api.post(route('worlds.sessions.travel', { world: worldId, session: sessionId }), { regionId: region.id, passageId: pendingPassage.id, followerIds })));
		setPendingPassage(null);
	};

	const goWithinRegion = ({ zoneId, passageId }) => {
		const passage = (layout?.passages ?? []).find((candidate) => candidate.id === passageId);
		if (zoneId ? !landInZone(zoneId) : !passage) return false;
		if (!zoneId) landPlayer(passage.arrival, passage.facing);
		creator.addLogLine(`went to ${zoneId ? (layout.zones ?? []).find((zone) => zone.id === zoneId)?.name ?? zoneId : 'a passage'}`);
		creator.close();
		return true;
	};
	/** Where the Creator menu sends the player: a zone, a passage, or the world's spawn. */
	const goTo = async ({ regionId, zoneId = null, passageId = null, spawn = false }) => {
		if (!sessionId || isTraveling.current) return false;
		if (!spawn && regionId === region?.id) return goWithinRegion({ zoneId, passageId });
		const followerIds = getFollowerIds();
		const followers = (world?.residents ?? []).filter((resident) => followerIds.includes(resident.id)).map((resident) => ({ resident, from: creatorResidents.placeOf(resident) }));
		const hasArrived = await travel(async (ids) => {
			const arrival = await creator.run(spawn ? 'went to the world spawn' : 'went to another region', () => api.post(creator.route('travel'), { ...(spawn ? { spawn } : { regionId, zoneId, passageId }), followerIds: ids }));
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
			landInZone(pendingZoneId.current);
			pendingZoneId.current = null;
		}, LANDING_POLL_MS);
		return () => clearInterval(interval);
	}, [isReady, navigation, landInZone]);

	return { pendingPassage, requestPassage, confirmPassage, cancelPassage: () => setPendingPassage(null), goTo, flashKey };
}
