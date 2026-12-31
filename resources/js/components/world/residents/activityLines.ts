import type { Activity, WorldObject } from '../../../types/world.ts';

/** What the user does, on or at what, and whoever they lie on top of. */
interface DescribedActivity {
	activity: Pick<Activity, 'name' | 'posture'>;
	object?: Pick<WorldObject, 'name'> | null;
	onTopOf?: string | null;
}

const IRREGULAR: Record<string, string> = { have: 'has', be: 'is', do: 'does', go: 'goes' };

function thirdPerson(verb: string) {
	const lower = verb.toLowerCase();
	const irregular = IRREGULAR[lower];
	if (irregular) return irregular;
	if (/(s|sh|ch|x|z|o)$/.test(lower)) return `${lower}es`;
	if (/[^aeiou]y$/.test(lower)) return `${lower.slice(0, -1)}ies`;
	return `${lower}s`;
}

function lowerFirst(text: string) {
	return text.charAt(0).toLowerCase() + text.slice(1);
}

function placeSuffix(activity: DescribedActivity['activity'], object: DescribedActivity['object']) {
	if (!object) return '';
	const activityText = activity.name.toLowerCase();
	const namesObject = object.name.toLowerCase().split(/\s+/).some((word) => word.length >= 4 && activityText.includes(word));
	if (namesObject) return '';
	return ` ${activity.posture === 'lying' || activity.posture === 'reclining' ? 'on' : 'at'} the ${object.name.toLowerCase()}`;
}

function onTopSuffix(onTopOf: string | null) {
	return onTopOf ? ` on top of ${onTopOf}` : '';
}

/**
 * The user's activity in the third person, for the resident they are talking
 * to. `onTopOf` names whoever the user lies on in a shared spot, or "you".
 */
export function actionLine({ activity, object = null, onTopOf = null }: DescribedActivity): string {
	const [verb = '', ...rest] = activity.name.split(' ');
	return `*${[thirdPerson(verb), ...rest].join(' ')}${onTopSuffix(onTopOf)}${placeSuffix(activity, object)}*`;
}

export function getUpLine(object: Pick<WorldObject, 'name'>, offOf: string | null = null): string {
	return offOf ? `*gets up off ${offOf}*` : `*gets up from the ${object.name.toLowerCase()}*`;
}

/** The user's activity as seen by a resident who was not addressed, in their own voice. */
export function observationLine({ activity, object = null, onTopOf = null }: DescribedActivity): string {
	return `*I see the user ${lowerFirst(activity.name)}${onTopSuffix(onTopOf)}${placeSuffix(activity, object)}*`;
}

export function observationGetUpLine(object: Pick<WorldObject, 'name'>, offOf: string | null = null): string {
	return offOf ? `*I see the user get up off ${offOf}*` : `*I see the user get up from the ${object.name.toLowerCase()}*`;
}

export function joinLines(lines: string[]): string {
	return lines.join(' ');
}
