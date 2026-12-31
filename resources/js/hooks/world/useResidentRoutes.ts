import { useEffect, useRef } from 'react';
import type { RegionLayout, Resident } from '../../types/world.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { executeAction } from '../../components/world/residents/residentActions.ts';
import { areaIn } from '../../components/world/navigation/zoneAccess.ts';
import { nextStopIndex, routeAction, routePause } from '../../components/world/residents/residentRoutes.ts';
import { isIdle } from '../../components/world/residents/residentDetail.ts';
import { onSameFloor } from '../../components/world/navigation/worldLocation.ts';

const STAGGER_MS = 1500;
const RECHECK_MS = 3000;
const FAILED_STOP_WAIT_MS = 8000;

interface ResidentRoutesOptions {
	enabled: boolean;
	paused: boolean;
	residents: Resident[] | undefined;
	regionId: number | undefined;
	layout: RegionLayout | undefined;
	chatResidentId: number | null;
	live: LiveWorld;
	isBusy: (residentId: number) => boolean;
}

/**
 * Walks the world's route residents through their stops in a loop, pausing
 * at each one. A resident stops where they are while the user talks to them or
 * while they are in a conversation, and picks the route up again afterwards;
 * nobody walks while the world is paused or the page is hidden, and a resident
 * on another floor from the user or more than 60 m from them waits at their
 * stop until the user comes back.
 */
export function useResidentRoutes({ enabled, paused, residents, regionId, layout, chatResidentId, live, isBusy }: ResidentRoutesOptions): void {
	const { residentCommands, occupiedSpots, getPositions } = live;
	const chatResidentRef = useRef(chatResidentId);
	const walkingRef = useRef(new Set<number>());
	const current = { paused, residents, regionId, layout, isBusy };
	const latestRef = useRef(current);

	useEffect(() => {
		latestRef.current = current;
	});

	useEffect(() => {
		chatResidentRef.current = chatResidentId;
		if (chatResidentId !== null && walkingRef.current.has(chatResidentId)) {
			void residentCommands.current.get(chatResidentId)?.stop();
		}
	}, [chatResidentId, residentCommands]);

	const routeIds = (residents ?? []).filter((resident) => resident.behavior === 'route').map((resident) => resident.id).join(',');

	useEffect(() => {
		if (!enabled || !routeIds) return undefined;
		let cancelled = false;
		const timers = new Set<ReturnType<typeof setTimeout>>();
		const walking = walkingRef.current;
		const commandsByResident = residentCommands.current;
		const latest = () => latestRef.current;
		const sleep = (ms: number) => new Promise<void>((resolve) => {
			const timer = setTimeout(() => {
				timers.delete(timer);
				resolve();
			}, ms);
			timers.add(timer);
		});
		const idle = (residentId: number) => {
			const { user, residents: positions } = getPositions();
			return isIdle(positions[residentId], user) || !onSameFloor(latest().layout, user, positions[residentId]);
		};
		const held = (residentId: number) => document.visibilityState === 'hidden' || chatResidentRef.current === residentId || latest().isBusy(residentId) || latest().paused || idle(residentId);

		const walk = async (resident: Resident, index: number) => {
			const route = resident.behaviorSettings?.route ?? [];
			if (route.length === 0) return;
			let stopIndex = 0;
			await sleep(index * STAGGER_MS);
			while (!cancelled) {
				const commands = residentCommands.current.get(resident.id);
				if (!commands || held(resident.id)) {
					await sleep(RECHECK_MS);
					continue;
				}
				const stop = route[stopIndex];
				if (!stop) return;
				const action = routeAction(stop);
				walking.add(resident.id);
				const result = action.verb === 'go_to_point'
					? await commands.goTo(action.point)
					: await executeAction(action, {
						commands,
						layout: latest().layout,
						fromUser: false,
						zoneAccess: resident.zoneAccess,
						area: areaIn(resident, latest().regionId),
						residentId: resident.id,
						occupiedSpots: occupiedSpots.current,
					});
				walking.delete(resident.id);
				if (cancelled) return;
				if (result.outcome === 'interrupted') {
					await sleep(RECHECK_MS);
					continue;
				}
				if (result.outcome === 'failed') {
					console.warn(`[useResidentRoutes] ${resident.assistant.name} could not reach stop ${stopIndex + 1}: ${result.reason}`);
				}
				await sleep(result.outcome === 'failed' ? FAILED_STOP_WAIT_MS : routePause(stop));
				stopIndex = nextStopIndex(stopIndex, route);
			}
		};

		(latest().residents ?? []).filter((resident) => resident.behavior === 'route').forEach((resident, index) => { void walk(resident, index); });

		return () => {
			cancelled = true;
			for (const timer of timers) clearTimeout(timer);
			for (const residentId of walking) void commandsByResident.get(residentId)?.stop();
		};
	}, [enabled, routeIds, residentCommands, occupiedSpots, getPositions]);
}
