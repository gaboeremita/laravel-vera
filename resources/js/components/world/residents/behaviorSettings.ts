import type { BehaviorSettings } from '../../../types/world.ts';
import { isFields, isName } from '../navigation/zoneAccess.ts';

const KEYS = ['radius', 'homeSpot', 'route', 'area', 'decisionSeconds', 'greetOnArrival', 'makesItemsAt'];

function routeError(route: unknown): string | null {
	if (!Array.isArray(route) || route.length < 2) return '"route" must be a list of at least two stops';
	for (const [index, stop] of (route as unknown[]).entries()) {
		if (!isFields(stop)) return `Stop ${index + 1} must be an object`;
		if (!isName(stop.target) && !isFields(stop.point)) return `Stop ${index + 1} needs a "target" or a "point"`;
		if (stop.pause !== undefined && typeof stop.pause !== 'number') return `Stop ${index + 1}: "pause" must be a number of seconds`;
	}
	return null;
}

/** The behavior settings JSON typed into the resident editor, or an error saying what is wrong with it. */
export function parseBehaviorSettings(text: string): { behaviorSettings: BehaviorSettings | null; error: string | null } {
	if (text.trim() === '') return { behaviorSettings: null, error: null };
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return { behaviorSettings: null, error: 'Not valid JSON' };
	}
	if (!isFields(value)) return { behaviorSettings: null, error: 'Must be an object' };
	const unknownKey = Object.keys(value).find((key) => !KEYS.includes(key));
	if (unknownKey) return { behaviorSettings: null, error: `Unknown key "${unknownKey}"; allowed: ${KEYS.join(', ')}` };
	if (value.homeSpot !== undefined && !(isFields(value.homeSpot) && isName(value.homeSpot.spotId) && isName(value.homeSpot.activityId))) {
		return { behaviorSettings: null, error: '"homeSpot" needs a "spotId" and an "activityId"' };
	}
	if (value.route !== undefined) {
		const error = routeError(value.route);
		if (error) return { behaviorSettings: null, error };
	}
	if (value.area !== undefined && !(Array.isArray(value.area) && value.area.every(isName))) {
		return { behaviorSettings: null, error: '"area" must be a list of zone ids' };
	}
	const pace = value.decisionSeconds;
	if (pace !== undefined && !(isFields(pace) && typeof pace.min === 'number' && typeof pace.max === 'number' && pace.min <= pace.max)) {
		return { behaviorSettings: null, error: '"decisionSeconds" needs a "min" and a "max", in seconds' };
	}
	if (value.greetOnArrival !== undefined && typeof value.greetOnArrival !== 'boolean') {
		return { behaviorSettings: null, error: '"greetOnArrival" must be true or false' };
	}
	if (value.makesItemsAt !== undefined && !(Array.isArray(value.makesItemsAt) && value.makesItemsAt.every(isName))) {
		return { behaviorSettings: null, error: '"makesItemsAt" must be a list of activity ids' };
	}
	return { behaviorSettings: value, error: null };
}

/** The behavior settings text with greetOnArrival switched on or off; unchanged when the text is not valid. */
export function withGreetOnArrival(text: string, enabled: boolean): string {
	const { behaviorSettings, error } = parseBehaviorSettings(text);
	if (error) return text;
	const { greetOnArrival, ...rest } = behaviorSettings ?? {};
	return behaviorSettingsText(enabled ? { ...rest, greetOnArrival: true } : rest);
}

export function behaviorSettingsText(behaviorSettings: BehaviorSettings | null | undefined): string {
	return behaviorSettings && Object.keys(behaviorSettings).length > 0 ? JSON.stringify(behaviorSettings) : '';
}
