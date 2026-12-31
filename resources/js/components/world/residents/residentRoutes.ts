import type { Point, RouteStop } from '../../../types/world.ts';

type StopAction =
	| { verb: 'go_to_point'; point: Point }
	| { verb: 'use'; target?: string; activity: string }
	| { verb: 'go_to'; target?: string };

const DEFAULT_PAUSE_SECONDS = 5;

/** What a resident does at a stop of their route: walk to a point, take a spot for its activity, or walk to a place or thing. */
export function routeAction(stop: RouteStop): StopAction {
	if (stop.point) return { verb: 'go_to_point', point: stop.point };
	if (stop.activity) return { verb: 'use', target: stop.target, activity: stop.activity };
	return { verb: 'go_to', target: stop.target };
}

/** How long a resident stays at a stop before heading to the next one, in milliseconds. */
export function routePause(stop: RouteStop): number {
	return (stop.pause ?? DEFAULT_PAUSE_SECONDS) * 1000;
}

/** The stop after this one; the route loops back to its first stop. */
export function nextStopIndex(index: number, route: RouteStop[]): number {
	return route.length === 0 ? 0 : (index + 1) % route.length;
}
