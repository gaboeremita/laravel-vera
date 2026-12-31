import type { Posture } from '../../../types/assistants.ts';
import type { ActionResult, BodyState, GroundPoint, OccupiedSpots, Outline, Point, RegionLayout, ResidentAction, Spot, ZoneAccess } from '../../../types/world.ts';
import { claimSpot, releaseSpot } from '../navigation/spotOccupancy.ts';
import { floorAt, zoneAt } from '../navigation/worldLocation.ts';
import { canEnterZone, withinArea } from '../navigation/zoneAccess.ts';
import type { CurrentPlacement } from './residentStance.ts';

/** A spot to take, and what to do there. `onLeave` runs once the resident gives it back. */
export interface SpotUse extends Pick<Spot, 'position' | 'approach' | 'facing'> {
	spotId: string;
	activityId: string;
	posture: Posture;
	poseName: string | null;
	onLeave: () => void;
}

export interface ZoneUse {
	activityId: string;
	posture: Posture;
	poseName: string | null;
}

/** What a resident can be told to do. An action resolves to how it ended, and a new one interrupts the one under way. */
export interface ResidentCommands {
	teleport: (position: Point, facing?: number) => void;
	/** Lifts them off the ground, and returns where they were. */
	carry: () => { position: Point; facing: number };
	release: () => void;
	goTo: (target: Point, options?: { near?: boolean; towardUser?: boolean }) => Promise<ActionResult>;
	follow: (getTarget: () => Point | null) => Promise<ActionResult>;
	isFollowing: () => boolean;
	stop: () => Promise<ActionResult>;
	faceToward: (point: GroundPoint) => void;
	talk: (seconds: number) => void;
	inTalkingReach: (target: Point) => boolean;
	/** Walks to the nearest place close to somebody that also has a clear view of them, going around what stands between. */
	approach: (target: Point) => Promise<ActionResult>;
	use: (use: SpotUse) => Promise<ActionResult>;
	/** An activity of a whole zone belongs to no spot, so they leave any they hold even when their posture stays the same. */
	zone: (use: ZoneUse) => Promise<ActionResult>;
	swimToEdge: () => Promise<ActionResult>;
	/** Strolls, or swims, between random reachable places, pausing at each, inside a zone's outline or around where they are. */
	wander: (around?: { outline?: Outline | null; y?: number | null }) => Promise<ActionResult>;
	hold: (milliseconds: number) => Promise<ActionResult>;
	pose: (name: string, posture?: Posture) => Promise<ActionResult>;
	/** A pose that goes with what they say: it never gets them up from a seat, and leaves whatever they are doing running. */
	gesture: (name: string) => Promise<{ played: boolean }>;
	/** Waves at the user as a conversation with them opens. */
	greet: () => void;
	/** Strikes a pose in a conversation with the user, turning to them. */
	react: (name: string) => void;
	posture: () => Posture;
	bodyState: () => BodyState;
	state: () => CurrentPlacement;
}

/** Whoever a resident talks to, as an action names them. */
export type ActionTarget = ResidentAction['target'];

interface ActionContext {
	commands: ResidentCommands | undefined;
	layout: RegionLayout | null | undefined;
	getFollowTarget?: () => Point | null;
	getResidentPosition?: (residentId: number) => Point | null;
	/** Says an action's line: true once it is said, false or the reason when it isn't. */
	onSpeak?: (action: ResidentAction) => Promise<boolean | string>;
	claimTarget?: (target: ActionTarget) => boolean;
	releaseTarget?: (target: ActionTarget) => void;
	fromUser: boolean;
	zoneAccess?: ZoneAccess | null;
	area?: string[];
	residentId: number;
	occupiedSpots: OccupiedSpots;
	/** Resolves to the id a step is recorded under, which `onStepEnd` gets back. */
	onStepStart?: ((step: ResidentAction, index: number, total: number) => Promise<number | null>) | null;
	onStepEnd?: ((step: ResidentAction, index: number, result: ActionResult, started: number | null) => Promise<void>) | null;
}

interface ResolvedTarget {
	point: Point;
	near: boolean;
	zoneId: string | null;
}

const failed = (reason: string): ActionResult => ({ outcome: 'failed', reason });
const COMPLETED: ActionResult = { outcome: 'completed', reason: null };

function resolveTarget(layout: ActionContext['layout'], id: ActionTarget): ResolvedTarget | null {
	const zone = layout?.zones?.find((candidate) => candidate.id === id);
	if (zone) return { point: zone.entry, near: false, zoneId: zone.id };

	const object = layout?.objects?.find((candidate) => candidate.id === id);
	if (!object) return null;
	return { point: object.spots[0]?.approach ?? object.position, near: true, zoneId: object.zoneId ?? null };
}

const DO_HOLD_MS = 6000;

/**
 * Why talking to someone did not happen when they were already busy: an
 * ordinary outcome for the resident to learn from, so it isn't reported as a failure.
 */
export const USER_BUSY = 'the user is busy';
export const RESIDENT_BUSY = 'they are busy';
export const OUTSIDE_AREA = 'that is outside the area you keep to';

/** Walks toward someone who keeps moving before a resident gives up on reaching them. */
const TALK_ATTEMPTS = 3;

/** A step of a plan in a few words, for thought bubbles and failure reasons. */
export function describeStep(step: ResidentAction): string {
	switch (step.verb) {
		case 'go_to': return `go to ${step.target}`;
		case 'use': return `${step.activity} at ${step.target}`;
		case 'zone': return step.activity ?? step.verb;
		case 'pose': return String(step.target);
		case 'do': return step.description ?? step.verb;
		case 'swim_to_edge': return 'swim to the edge';
		case 'wander': return step.target ? `wander around ${step.target}` : 'wander around';
		case 'talk_to': return step.target === 'user' ? 'talk to the user' : 'talk to someone';
		default: return step.verb;
	}
}

function findSpot(layout: ActionContext['layout'], spotId: ActionTarget) {
	for (const object of layout?.objects ?? []) {
		const spot = object.spots.find((candidate) => candidate.id === spotId);
		if (spot) return { object, spot };
	}
	return null;
}

async function talkTo(action: ResidentAction, toUser: boolean, commands: ResidentCommands, { layout, getFollowTarget, getResidentPosition, onSpeak }: ActionContext): Promise<ActionResult> {
	const locate = () => (toUser ? getFollowTarget?.() : getResidentPosition?.(Number(action.target))) ?? null;
	const within = (target: Point) => {
		const own = commands.state().position;
		return (floorAt(layout, own.y)?.id ?? null) === (floorAt(layout, target.y)?.id ?? null) && commands.inTalkingReach(target);
	};
	let target = locate();
	for (let attempt = 0; target && !within(target) && attempt < TALK_ATTEMPTS; attempt++) {
		const arrival = await commands.approach(target);
		if (arrival.outcome !== 'completed') return arrival;
		target = locate();
	}
	if (!target || !within(target)) return failed(toUser ? 'could not reach the user' : 'could not reach them');
	commands.faceToward(target);
	const spoke = await onSpeak?.(action);
	if (spoke === false) return failed('could not start talking');
	if (typeof spoke === 'string') return failed(spoke);
	return COMPLETED;
}

/**
 * Runs one action for a resident and resolves with its outcome. A plan runs
 * its steps in order, calling onStepStart and onStepEnd around each, and
 * stops at the first step that does not complete.
 */
export async function executeAction(action: ResidentAction, context: ActionContext): Promise<ActionResult> {
	const { commands, layout, getFollowTarget, fromUser, zoneAccess, area = [], residentId, occupiedSpots, claimTarget, releaseTarget, onStepStart, onStepEnd } = context;
	if (!commands) return failed('not ready to move yet');
	const keepsToArea = !fromUser && area.length > 0;
	const keptOut = (zoneId: string | null) => !fromUser && zoneId !== null && !canEnterZone(layout, zoneId, zoneAccess);
	const outsideArea = (zoneId: string | null) => keepsToArea && !withinArea(layout, zoneId, area);

	switch (action.verb) {
		case 'go_to': {
			if (action.target === 'user') {
				const user = getFollowTarget?.();
				if (!user) return failed('could not find the user');
				if (outsideArea(zoneAt(layout, user)?.id ?? null)) return failed(OUTSIDE_AREA);
				return commands.goTo(user, { near: true, towardUser: true });
			}
			const target = resolveTarget(layout, action.target);
			if (!target) return failed(`there is no place or thing called "${action.target}" here any more`);
			if (keptOut(target.zoneId)) return failed('that is a private place');
			if (outsideArea(target.zoneId)) return failed(OUTSIDE_AREA);
			return commands.goTo(target.point, { near: target.near });
		}
		case 'follow':
			if (keepsToArea) return failed(OUTSIDE_AREA);
			return getFollowTarget ? commands.follow(getFollowTarget) : failed('could not find the user');
		case 'swim_to_edge':
			return commands.swimToEdge();
		case 'wander': {
			const zoneId = action.target ?? (keepsToArea ? area[0] : null);
			if (!zoneId) return commands.wander();
			const zone = layout?.zones?.find((candidate) => candidate.id === zoneId);
			if (!zone) return failed(`there is no place called "${zoneId}" here any more`);
			if (keptOut(zone.id)) return failed('that is a private place');
			if (outsideArea(zone.id)) return failed(OUTSIDE_AREA);
			return commands.wander({ outline: zone.outline, y: zone.entry.y });
		}
		case 'stop':
			return commands.stop();
		case 'use': {
			const found = findSpot(layout, action.target);
			if (!found) return failed(`there is no spot called "${action.target}" here any more`);
			const { object, spot } = found;
			const activity = spot.activities.find((candidate) => candidate.id === action.activity);
			if (!activity) return failed(`"${action.activity}" cannot be done at ${spot.id}`);
			if (keptOut(object.zoneId)) return failed('that is a private place');
			if (outsideArea(object.zoneId)) return failed(OUTSIDE_AREA);
			if (!claimSpot(occupiedSpots, spot, residentId)) return failed('spot taken');
			const release = () => releaseSpot(occupiedSpots, spot.id, residentId);
			const result = await commands.use({
				spotId: spot.id,
				activityId: activity.id,
				position: spot.position,
				approach: spot.approach,
				facing: spot.facing,
				posture: activity.posture ?? 'standing',
				poseName: action.pose !== undefined ? action.pose : activity.pose ?? null,
				onLeave: release,
			});
			if (result.outcome !== 'completed') release();
			return result;
		}
		case 'zone': {
			const activity = layout?.zones?.flatMap((zone) => zone.activities).find((candidate) => candidate.id === action.activity);
			if (!activity) return failed(`there is no activity called "${action.activity}" here any more`);
			return commands.zone({ activityId: activity.id, posture: activity.posture ?? 'standing', poseName: action.pose !== undefined ? action.pose : activity.pose ?? null });
		}
		case 'pose':
			return commands.pose(String(action.target));
		case 'do':
			return action.pose ? commands.pose(action.pose) : commands.hold(DO_HOLD_MS);
		case 'plan': {
			const steps = action.steps ?? [];
			for (const [index, step] of steps.entries()) {
				const started = await onStepStart?.(step, index, steps.length) ?? null;
				const result = await executeAction(step, { ...context, onStepStart: null, onStepEnd: null });
				await onStepEnd?.(step, index, result, started);
				if (result.outcome !== 'completed') {
					return { outcome: result.outcome, reason: `step ${index + 1} of ${steps.length} (${describeStep(step)}): ${result.reason}` };
				}
			}
			return COMPLETED;
		}
		case 'talk_to': {
			const toUser = action.target === 'user';
			// Only one resident at a time can be on the way to talk to someone.
			// A claim on a resident lasts until their conversation starts; on
			// the user, until they answer or the invite runs out.
			if (claimTarget && !claimTarget(action.target)) return failed(toUser ? USER_BUSY : RESIDENT_BUSY);
			const result = await talkTo(action, toUser, commands, context);
			if (!toUser || result.outcome !== 'completed') releaseTarget?.(action.target);
			return result;
		}
		case 'stay':
		case 'think':
		case 'remember':
			return COMPLETED;
		default:
			return failed('that cannot be done yet');
	}
}
