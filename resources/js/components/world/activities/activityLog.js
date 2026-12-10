import { route } from 'ziggy-js';
import { api, readJson } from '../../../utils/api.js';

/** Records that a resident started an action and resolves with the activity id. */
export async function startActivity({ worldId, sessionId, residentId }, { verb, target = null, activity = null, reason = null, narration = null, source = 'requested', position = null }) {
	const started = await readJson(await api.post(route('worlds.sessions.residents.activities.store', { world: worldId, session: sessionId, resident: residentId }), {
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
export function planStepEntry(step, index, total, goal) {
	return { verb: step.verb, target: step.verb === 'do' ? step.description : step.target, activity: step.activity, reason: `step ${index + 1} of ${total} of ${goal}` };
}

/** Records how an action a resident started turned out. */
export async function finishActivity({ worldId, sessionId, residentId }, activityId, { outcome, reason }) {
	await readJson(await api.patch(route('worlds.sessions.residents.activities.update', { world: worldId, session: sessionId, resident: residentId, activity: activityId }), { outcome, reason }));
}
