import type { ActivityEntry } from '../../../store/world/residentActivities.ts';
import type { ResidentAction } from '../../../types/world.ts';

/** What to record when a plan toward `goal` starts one of its steps. */
export function planStepEntry(step: ResidentAction, index: number, total: number, goal: ResidentAction['target']): ActivityEntry {
	return { verb: step.verb, target: step.verb === 'do' ? step.description : step.target, activity: step.activity, reason: `step ${index + 1} of ${total} of ${goal}` };
}
