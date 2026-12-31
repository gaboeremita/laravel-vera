import { finishActivity, planStepEntry, startActivity } from '../../components/world/activities/activityLog.ts';
import type { ActivityEntry } from '../../components/world/activities/activityLog.ts';
import type { ActionResult, CurrentWorld, Resident, ResidentAction } from '../../types/world.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { executeAction } from '../../components/world/residents/residentActions.ts';
import { areaIn } from '../../components/world/navigation/zoneAccess.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

interface ResidentActionsOptions {
	worldId: number | string;
	sessionId: number | string | null;
	world: CurrentWorld | null;
	live: LiveWorld;
}

type RunResidentAction = (resident: Resident, action: ResidentAction, why?: Pick<ActivityEntry, 'reason' | 'narration'>) => Promise<void>;

/**
 * Returns the function that runs what the user asks a resident to do, and
 * keeps it in the session's activity log together with how it turned out.
 */
export default function useResidentActions({ worldId, sessionId, world, live }: ResidentActionsOptions): RunResidentAction {
	const dispatch = useAppDispatch();
	const { residentCommands, residentPositions, occupiedSpots, getFollowTarget } = live;

	return async (resident, action, { reason = null, narration = null } = {}) => {
		const name = resident.assistant.name;
		const record = async (entry: ActivityEntry) => {
			if (!sessionId) return null;
			try {
				return await startActivity({ worldId, sessionId, residentId: resident.id }, { ...entry, position: residentPositions.current.get(resident.id) });
			} catch (error) {
				console.error(`[useResidentActions] could not record ${name}'s ${entry.verb} action`, error);
				dispatch(toastShown(`Could not record ${name}'s action (${failureReason(error, 'unknown error')}), so they won't remember it`, 'error'));
				return null;
			}
		};
		const report = async (activityId: number | null, result: ActionResult) => {
			if (!activityId || !sessionId) return;
			try {
				await finishActivity({ worldId, sessionId, residentId: resident.id }, activityId, result);
			} catch (error) {
				console.error(`[useResidentActions] could not report the outcome of ${name}'s action`, error);
				dispatch(toastShown(`Could not save how ${name}'s action went (${failureReason(error, 'unknown error')})`, 'error'));
			}
		};

		const activityId = await record({ verb: action.verb, target: action.target ?? null, activity: action.activity ?? null, reason, narration });
		const result = await executeAction(action, {
			commands: residentCommands.current.get(resident.id),
			layout: world?.layout,
			getFollowTarget,
			fromUser: true,
			zoneAccess: resident.zoneAccess,
			area: areaIn(resident, world?.regionId),
			residentId: resident.id,
			occupiedSpots: occupiedSpots.current,
			onStepStart: (step, index, total) => record(planStepEntry(step, index, total, action.target)),
			onStepEnd: (step, index, stepResult, stepActivityId) => report(stepActivityId, stepResult),
		});
		if (result.outcome === 'failed') {
			const attempted = action.verb === 'plan' ? action.target : action.target ? `${action.verb.replace('_', ' ')} ${action.target}` : action.verb;
			console.error(`[useResidentActions] ${name} could not ${attempted}: ${result.reason}`);
			dispatch(toastShown(`${name} couldn't ${attempted}: ${result.reason}`, 'error'));
		}
		await report(activityId, result);
	};
}
