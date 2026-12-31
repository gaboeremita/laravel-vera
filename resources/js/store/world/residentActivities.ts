import { route } from 'ziggy-js';
import type { ActionResult, Point, ResidentAction } from '../../types/world.ts';
import { withReason } from '../requestServer.ts';
import { serverApi } from '../serverApi.ts';
import { residentParams } from './sessions.ts';
import type { ResidentOfSession } from './sessions.ts';

/** What a resident chose to do: an action, a pose, or nothing but a thought. */
export interface Decision {
	line: string | null;
	action: ResidentAction | null;
	pose: string | null;
	activityId: number;
}

/** Whether the user asked for an activity, or the resident chose it. */
type ActivitySource = 'requested' | 'idle';

export interface ActivityEntry {
	verb: string;
	target?: string | number | null;
	activity?: string | null;
	reason?: string | null;
	narration?: string | null;
	source?: ActivitySource;
	position?: Point | null;
}

interface NamedResident extends ResidentOfSession {
	residentName: string;
}

interface FinishedActivity extends NamedResident {
	activityId: number;
	source: ActivitySource;
	result: ActionResult;
}

/** The refusals that mean a resident decides a moment later: they are frozen, or decided something just now. */
const NOT_NOW = [409, 429];

export const residentActivitiesApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** Has a resident choose what they do next. `moment` tells the server what the world is like around them. */
		decide: build.mutation<Decision, NamedResident & { moment: object }>({
			query: ({ residentName, moment, ...resident }) => ({
				url: route('worlds.sessions.residents.decisions.store', residentParams(resident)),
				method: 'POST',
				body: moment,
				failure: ({ status, message }) => (NOT_NOW.includes(status ?? 0) ? null : `${residentName} couldn't decide what to do: ${message || 'unknown error'}`),
			}),
		}),
		/** Records that a resident started an action. The user hears about a failure when they asked for it. */
		startActivity: build.mutation<{ id: number }, NamedResident & { entry: ActivityEntry }>({
			query: ({ residentName, entry: { verb, target = null, activity = null, reason = null, narration = null, source = 'requested', position = null }, ...resident }) => ({
				url: route('worlds.sessions.residents.activities.store', residentParams(resident)),
				method: 'POST',
				body: { verb, target, activity, reason, narration, source, position: position && { x: position.x, y: position.y, z: position.z } },
				failure: source === 'requested' ? (error) => `${withReason(`Could not record ${residentName}'s action`)(error)}, so they won't remember it` : undefined,
			}),
		}),
		/** Records how an action a resident started turned out. */
		finishActivity: build.mutation<unknown, FinishedActivity>({
			query: ({ residentName, activityId, source, result: { outcome, reason }, ...resident }) => ({
				url: route('worlds.sessions.residents.activities.update', { ...residentParams(resident), activity: activityId }),
				method: 'PATCH',
				body: { outcome, reason },
				failure: source === 'requested' ? withReason(`Could not save how ${residentName}'s action went`) : undefined,
			}),
		}),
	}),
});
