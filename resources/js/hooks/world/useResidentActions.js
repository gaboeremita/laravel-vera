import { finishActivity, planStepEntry, startActivity } from '../../components/world/activities/activityLog.js';
import { executeAction } from '../../components/world/residents/residentActions.js';
import { areaIn } from '../../components/world/navigation/zoneAccess.js';

/**
 * Returns the function that runs what the user asks a resident to do, and
 * keeps it in the session's activity log together with how it turned out.
 */
export default function useResidentActions({ worldId, sessionId, world, live, addToast }) {
	const { residentCommands, residentPositions, occupiedSpots, getFollowTarget } = live;

	return async (resident, action, { reason = null, narration = null } = {}) => {
		const log = { worldId, sessionId, residentId: resident.id };
		const name = resident.assistant.name;
		const record = async (entry) => {
			if (!sessionId) return null;
			try {
				return await startActivity(log, { ...entry, position: residentPositions.current.get(resident.id) });
			} catch (error) {
				console.error(`[useResidentActions] could not record ${name}'s ${entry.verb} action`, error);
				addToast(`Could not record ${name}'s action (${error.message}), so they won't remember it`, 'error');
				return null;
			}
		};
		const report = async (activityId, result) => {
			if (!activityId) return;
			try {
				await finishActivity(log, activityId, result);
			} catch (error) {
				console.error(`[useResidentActions] could not report the outcome of ${name}'s action`, error);
				addToast(`Could not save how ${name}'s action went (${error.message})`, 'error');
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
			addToast(`${name} couldn't ${attempted}: ${result.reason}`, 'error');
		}
		await report(activityId, result);
	};
}
