import { useEffect, useRef } from 'react';
import type { ActionResult, RegionLayout, Resident } from '../../types/world.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentTalks } from './useResidentTalks.ts';
import { OUTSIDE_AREA, RESIDENT_BUSY, USER_BUSY, describeStep, executeAction } from '../../components/world/residents/residentActions.ts';
import { areaIn } from '../../components/world/navigation/zoneAccess.ts';
import { planStepEntry } from '../../components/world/activities/activityLog.ts';
import { idleWait } from '../../components/world/residents/residentMotion.ts';
import { onSameFloor } from '../../components/world/navigation/worldLocation.ts';
import { decisionPace, isFar, isIdle } from '../../components/world/residents/residentDetail.ts';
import { errorStatus } from '../../utils/api.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';
import { residentActivitiesApi } from '../../store/world/residentActivities.ts';
import type { ActivityEntry, Decision } from '../../store/world/residentActivities.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

const STAGGER_MS = 2000;
const RECHECK_MS = 5000;
const RATE_LIMITED_WAIT_MS = 8000;
const USER_AWAY_MS = 5 * 60 * 1000;
const USER_INPUT_EVENTS = ['keydown', 'mousedown', 'mousemove', 'wheel', 'touchstart'];
const NO_FROZEN: number[] = [];

interface ResidentAgencyOptions {
	enabled: boolean;
	paused: boolean;
	sessionIds: SessionIds | null;
	residents: Resident[] | undefined;
	regionId: number | undefined;
	layout: RegionLayout | undefined;
	chatResidentId: number | null;
	live: LiveWorld;
	talks: ResidentTalks;
	frozenResidentIds?: number[];
}

/**
 * Runs the self-chosen activities of the world's autonomous residents while
 * the user is in the world: each one decides their next step 10–30 s after the
 * previous one finishes (or at their own pace; one to two minutes when they are
 * more than 30 m from the user), skipping while the user talks to them, while
 * they are busy with another resident, while they are on another floor from the
 * user or more than 60 m from them, while the world is paused or the page is
 * hidden, and after five minutes with no input from the user.
 */
export function useResidentAgency({ enabled, paused, sessionIds, residents, regionId, layout, chatResidentId, live, talks, frozenResidentIds = NO_FROZEN }: ResidentAgencyOptions): void {
	const dispatch = useAppDispatch();
	const { residentCommands, occupiedSpots, getPositions, getFollowTarget, getResidentPosition } = live;
	const chatResidentRef = useRef(chatResidentId);
	const runningRef = useRef(new Map<number, number>());
	const current = { paused, frozenResidentIds, residents, regionId, layout, describeFor: live.describeFor, talks };
	const latestRef = useRef(current);

	useEffect(() => {
		latestRef.current = current;
	});

	useEffect(() => {
		chatResidentRef.current = chatResidentId;
		if (chatResidentId !== null && runningRef.current.has(chatResidentId)) {
			void residentCommands.current.get(chatResidentId)?.stop();
		}
	}, [chatResidentId, residentCommands]);

	const frozenKey = frozenResidentIds.join(',');
	useEffect(() => {
		for (const residentId of frozenKey === '' ? [] : frozenKey.split(',').map(Number)) {
			if (runningRef.current.has(residentId)) void residentCommands.current.get(residentId)?.stop();
		}
	}, [frozenKey, residentCommands]);

	const autonomousIds = (residents ?? []).filter((resident) => resident.behavior === 'autonomous').map((resident) => resident.id).join(',');

	useEffect(() => {
		if (!enabled || !sessionIds || !autonomousIds) return undefined;
		const { decide: decideNext, startActivity, finishActivity } = residentActivitiesApi.endpoints;
		let cancelled = false;
		const timers = new Set<ReturnType<typeof setTimeout>>();
		const running = runningRef.current;
		const commandsByResident = residentCommands.current;
		let lastInputAt = Date.now();
		const noteInput = () => { lastInputAt = Date.now(); };
		for (const type of USER_INPUT_EVENTS) window.addEventListener(type, noteInput, { passive: true });
		const sleep = (ms: number) => new Promise<void>((resolve) => {
			const timer = setTimeout(() => {
				timers.delete(timer);
				resolve();
			}, ms);
			timers.add(timer);
		});

		const named = (resident: Resident) => ({ ...sessionIds, residentId: resident.id, residentName: resident.assistant.name });
		const reportOutcome = async (resident: Resident, activityId: number | null, result: ActionResult) => {
			if (activityId) await dispatch(finishActivity.initiate({ ...named(resident), activityId, source: 'idle', result }, { track: false }));
		};
		const recordStep = async (resident: Resident, entry: ActivityEntry) => {
			const { data: started } = await dispatch(startActivity.initiate({ ...named(resident), entry: { ...entry, source: 'idle', position: getResidentPosition(resident.id) } }, { track: false }));
			return started?.id ?? null;
		};

		const latest = () => latestRef.current;

		/** What a resident does next, or how long to wait before asking them again. */
		const decide = async (resident: Resident, usualWait: () => number): Promise<{ decision: Decision } | { retryIn: number }> => {
			const { describeFor, talks: { getUserBusyWith, getBusyResidents } } = latest();
			const moment = { ...describeFor(resident.id), userBusyWith: getUserBusyWith(), busyResidents: getBusyResidents() };
			const { data: decision, error } = await dispatch(decideNext.initiate({ ...named(resident), moment }, { track: false }));
			if (decision) return { decision };
			if (errorStatus(error) === 429) return { retryIn: RATE_LIMITED_WAIT_MS };
			return { retryIn: errorStatus(error) === 409 ? RECHECK_MS : usualWait() };
		};

		const live = async (resident: Resident, index: number) => {
			const ownPace = resident.behaviorSettings?.decisionSeconds ?? null;
			const paceNow = () => {
				const { user, residents: positions } = getPositions();
				return decisionPace(ownPace, isFar(positions[resident.id], user));
			};
			const occupied = () => chatResidentRef.current === resident.id || latest().frozenResidentIds.includes(resident.id) || latest().talks.isBusy(resident.id) || latest().paused;
			let wait = idleWait('standing', Math.random, paceNow()) + index * STAGGER_MS;
			while (!cancelled) {
				await sleep(wait);
				if (cancelled) return;
				const commands = residentCommands.current.get(resident.id);
				const userAway = Date.now() - lastInputAt > USER_AWAY_MS;
				const { user, residents: positions } = getPositions();
				const otherFloor = !onSameFloor(latest().layout, user, positions[resident.id]);
				const idle = isIdle(positions[resident.id], user);
				if (!commands || userAway || otherFloor || idle || document.visibilityState === 'hidden' || occupied()) {
					wait = RECHECK_MS;
					continue;
				}

				const outcome = await decide(resident, () => idleWait('standing', Math.random, paceNow()));
				if (cancelled) return;
				if ('retryIn' in outcome) {
					wait = outcome.retryIn;
					continue;
				}

				const { decision } = outcome;
				// A decision takes a while to arrive; whatever made the resident busy in the meantime wins over it.
				if (occupied()) {
					await reportOutcome(resident, decision.activityId, { outcome: 'interrupted', reason: 'they got busy with something else while deciding' });
					wait = RECHECK_MS;
					continue;
				}
				running.set(resident.id, decision.activityId);
				latest().talks.think(resident.id, decision.line || null);
				const { action: chosen } = decision;
				let result: ActionResult;
				if (chosen) {
					result = await executeAction(chosen, {
						commands,
						layout: latest().layout,
						getFollowTarget,
						getResidentPosition,
						onSpeak: (action) => latest().talks.speakTo(resident.id, action),
						claimTarget: (target) => latest().talks.claim(resident.id, target),
						releaseTarget: (target) => latest().talks.release(resident.id, target),
						fromUser: false,
						zoneAccess: resident.zoneAccess,
						area: areaIn(resident, latest().regionId),
						residentId: resident.id,
						occupiedSpots: occupiedSpots.current,
						onStepStart: (step, index, total) => {
							latest().talks.think(resident.id, `Step ${index + 1}/${total}: ${describeStep(step)} — ${decision.line}`);
							return recordStep(resident, planStepEntry(step, index, total, chosen.target));
						},
						onStepEnd: (step, index, stepResult, stepActivityId) => reportOutcome(resident, stepActivityId, stepResult),
					});
				} else if (decision.pose) {
					result = await commands.pose(decision.pose);
				} else {
					result = { outcome: 'completed', reason: null };
				}
				running.delete(resident.id);
				latest().talks.think(resident.id, null);
				if (result.outcome === 'failed' && ![USER_BUSY, RESIDENT_BUSY, OUTSIDE_AREA].includes(result.reason ?? '')) {
					console.error(`[useResidentAgency] ${resident.assistant.name}'s step failed: ${result.reason}`);
					dispatch(toastShown(`${resident.assistant.name} couldn't do what they chose: ${result.reason}`, 'error'));
				}
				await reportOutcome(resident, decision.activityId, result);
				wait = decision.action?.verb === 'plan' && result.outcome === 'failed' ? RATE_LIMITED_WAIT_MS : idleWait(commands.posture(), Math.random, paceNow());
			}
		};

		const pauseWhenHidden = () => {
			if (document.visibilityState !== 'hidden') return;
			for (const residentId of running.keys()) void residentCommands.current.get(residentId)?.stop();
		};
		document.addEventListener('visibilitychange', pauseWhenHidden);

		const autonomous = (latest().residents ?? []).filter((resident) => resident.behavior === 'autonomous');
		autonomous.forEach((resident, index) => { void live(resident, index); });

		return () => {
			cancelled = true;
			document.removeEventListener('visibilitychange', pauseWhenHidden);
			for (const type of USER_INPUT_EVENTS) window.removeEventListener(type, noteInput);
			for (const timer of timers) clearTimeout(timer);
			for (const residentId of running.keys()) void commandsByResident.get(residentId)?.stop();
		};
	}, [enabled, sessionIds, autonomousIds, residentCommands, occupiedSpots, getPositions, getFollowTarget, getResidentPosition, dispatch]);
}
