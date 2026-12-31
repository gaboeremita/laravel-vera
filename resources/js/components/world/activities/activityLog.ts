import { route } from 'ziggy-js';
import type { ActionResult, Point, ResidentAction } from '../../../types/world.ts';
import { api, readJson } from '../../../utils/api.ts';

/** Whose activity it is, and in which session of which world. */
interface ActivityOwner {
	worldId: number | string;
	sessionId: number | string;
	residentId: number;
}

export interface ActivityEntry {
	verb: string;
	target?: string | number | null;
	activity?: string | null;
	reason?: string | null;
	narration?: string | null;
	source?: 'requested' | 'idle';
	position?: Point | null;
}

/** Records that a resident started an action and resolves with the activity id. */
export async function startActivity({ worldId, sessionId, residentId }: ActivityOwner, { verb, target = null, activity = null, reason = null, narration = null, source = 'requested', position = null }: ActivityEntry): Promise<number> {
	const started = await readJson<{ id: number }>(await api.post(route('worlds.sessions.residents.activities.store', { world: worldId, session: sessionId, resident: residentId }), {
		verb,
		target,
		activity,
		reason,
		narration,
		source,
		position: position ? { x: position.x, y: position.y, z: position.z } : null,
	}));
	return started.id;
}

/** What to record when a plan toward `goal` starts one of its steps. */
export function planStepEntry(step: ResidentAction, index: number, total: number, goal: ResidentAction['target']): ActivityEntry {
	return { verb: step.verb, target: step.verb === 'do' ? step.description : step.target, activity: step.activity, reason: `step ${index + 1} of ${total} of ${goal}` };
}

/** Records how an action a resident started turned out. */
export async function finishActivity({ worldId, sessionId, residentId }: ActivityOwner, activityId: number, { outcome, reason }: ActionResult): Promise<void> {
	await readJson(await api.patch(route('worlds.sessions.residents.activities.update', { world: worldId, session: sessionId, resident: residentId, activity: activityId }), { outcome, reason }));
}
