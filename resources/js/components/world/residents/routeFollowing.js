import { facingAngleForMovement } from './residentMotion.js';

const WAYPOINT_REACHED = 0.35;
const FOLLOW_REPLAN_SECONDS = 0.5;
const FOLLOW_STOP_DISTANCE = 1.4;
const FOLLOW_RESUME_DISTANCE = 2.0;
const POOL_EDGE_RADIUS = 2.2;
const POOL_EDGE_DEPTH = 2.5;
const STUCK_SECONDS = 2;
const STUCK_MIN_PROGRESS = 0.05;
const MAX_REPLANS = 3;
const BACK_OFF_DISTANCE = 0.6;

const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The way to a target, or null. `near` settles for the closest reachable
 * place. Somebody swimming toward the user looks for the side of the pool
 * closest to them.
 */
export function findWay(grid, from, { target, near = false, towardUser = false }, isSwimming) {
	if (towardUser && isSwimming) return grid.findPathNear(from, target, POOL_EDGE_RADIUS, POOL_EDGE_DEPTH);
	return near ? grid.findPathNear(from, target) : grid.findPath(from, target);
}

/** A walk along a path to its destination, which ends once it is reached. */
export function createWalk({ target, near = false, towardUser = false }, path) {
	return { follows: false, target, near, towardUser, waypoints: path, index: Math.min(1, path.length - 1), moving: true, heading: null, replans: 0, progressAt: null, bestDistance: Infinity };
}

/** Keeping close to whatever `getTarget` returns, until something else ends it. */
export function createFollowing(getTarget) {
	return { follows: true, getTarget, waypoints: [], index: 0, moving: false, heading: null, replanAt: 0, progressAt: null, bestDistance: Infinity };
}

function takePath(route, path, elapsed) {
	if (!path || path.length < 2) return false;
	Object.assign(route, { waypoints: path, index: 1, moving: true, bestDistance: Infinity, progressAt: elapsed });
	return true;
}

/** Finds the way again for a body that was moved off its route; false when there is none from there. */
export function reroute(route, { grid, position, isSwimming, elapsed }) {
	if (route.follows) {
		route.replanAt = 0;
		return true;
	}
	return takePath(route, grid && findWay(grid, position, route, isSwimming), elapsed);
}

function keepUp(route, { grid, position, isSwimming, elapsed }) {
	if (elapsed < route.replanAt) return;
	route.replanAt = elapsed + FOLLOW_REPLAN_SECONDS;
	const target = route.getTarget();
	if (!target) return;
	const gap = flatDistance(target, position);
	if (gap <= FOLLOW_STOP_DISTANCE) route.moving = false;
	else if (grid && (route.moving || gap >= FOLLOW_RESUME_DISTANCE)) takePath(route, findWay(grid, position, { target, towardUser: true }, isSwimming), elapsed);
}

function nextWaypoint(route, position, elapsed) {
	while (route.waypoints[route.index] && flatDistance(route.waypoints[route.index], position) < WAYPOINT_REACHED) {
		route.index++;
		route.bestDistance = Infinity;
		route.progressAt = elapsed;
	}
	return route.waypoints[route.index] ?? null;
}

/**
 * Another way for a body that stopped getting closer. First it steps back and
 * lines up with the opening again; if it sticks at the same place, that spot
 * is ruled out and it looks for a different way.
 */
function wayAround(route, waypoint, { grid, position, facing, isSwimming }) {
	const { x, y, z } = position;
	if (route.replans === 0) {
		const backOff = grid.nearestPoint({ x: x + Math.sin(facing) * BACK_OFF_DISTANCE, y, z: z + Math.cos(facing) * BACK_OFF_DISTANCE });
		const onward = backOff && findWay(grid, backOff, route, isSwimming);
		if (onward) return [{ x, y, z }, backOff, ...onward.slice(1)];
	}
	grid.blockStep(position, waypoint);
	return findWay(grid, position, route, isSwimming);
}

/**
 * Moves a route on for the body at `position`, setting the heading it should
 * take. Returns how the route ended, or null while it goes on.
 */
export function advanceRoute(route, body) {
	const { grid, position, isWalking, elapsed } = body;
	if (route.follows) keepUp(route, body);
	if (!route.moving) return null;

	const waypoint = nextWaypoint(route, position, elapsed);
	if (!waypoint) {
		route.moving = false;
		return route.follows ? null : { outcome: 'completed', reason: null };
	}

	route.heading = facingAngleForMovement(waypoint.x - position.x, waypoint.z - position.z);
	const remaining = flatDistance(waypoint, position);
	if (route.progressAt === null || remaining < route.bestDistance - STUCK_MIN_PROGRESS) {
		route.bestDistance = remaining;
		route.progressAt = elapsed;
	}
	if (!isWalking || elapsed - route.progressAt <= STUCK_SECONDS) return null;

	if (route.follows) {
		route.moving = false;
		return null;
	}
	const path = grid && route.replans < MAX_REPLANS ? wayAround(route, waypoint, body) : null;
	if (!takePath(route, path, elapsed)) return { outcome: 'failed', reason: 'got stuck on the way' };
	route.replans++;
	return null;
}

/** How far the body still is from where its walk ends; a route that follows somebody has no end. */
export function distanceToEnd(route, position) {
	return route.follows ? Infinity : flatDistance(route.waypoints.at(-1), position);
}
