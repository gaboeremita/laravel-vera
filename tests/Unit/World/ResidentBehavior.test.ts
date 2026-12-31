import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBehaviorSettings } from '../../../resources/js/components/world/residents/behaviorSettings.ts';
import { homeState } from '../../../resources/js/components/world/residents/residentHome.ts';
import { nextStopIndex, routeAction, routePause } from '../../../resources/js/components/world/residents/residentRoutes.ts';
import { idleWait } from '../../../resources/js/components/world/residents/residentMotion.ts';
import { withinArea } from '../../../resources/js/components/world/navigation/zoneAccess.ts';
import { OUTSIDE_AREA, executeAction } from '../../../resources/js/components/world/residents/residentActions.ts';
import { fromPartial } from '../fromPartial.ts';
import type { ActionResult, Outline, Point, RegionLayout, Resident, Zone } from '../../../resources/js/types/world.ts';
import type { ResidentCommands } from '../../../resources/js/components/world/residents/residentActions.ts';

const zone = (id: string, parentId: string | null, [corner, ...corners]: [[x: number, z: number], ...Outline]) => fromPartial<Zone>({ id, parentId, name: id, private: false, floorId: null, minY: -1, maxY: 3, outline: [corner, ...corners], entry: { x: corner[0] + 1, y: 0, z: corner[1] + 1 }, activities: [] });
const yard = zone('fork-yard', null, [[0, 0], [10, 0], [10, 10], [0, 10]]);
const layout = fromPartial<RegionLayout>({
	floors: [],
	zones: [
		yard,
		zone('fork-garage', 'fork-yard', [[6, 6], [10, 6], [10, 10], [6, 10]]),
		zone('pipe-street', null, [[-20, 0], [0, 0], [0, 10], [-20, 10]]),
	],
	objects: [{
		id: 'zombie-throne', name: 'Throne', zoneId: 'fork-garage', position: { x: 8, y: 0, z: 8 },
		spots: [{ id: 'zombie-throne-seat', position: { x: 8, y: 0.87, z: 8.5 }, approach: { x: 8, y: 0, z: 7.9 }, facing: Math.PI, capacity: 1, activities: [{ id: 'hold-court', name: 'Hold court', posture: 'sitting', pose: 'talk' }] }],
	}],
});

type Call = ['goTo', Point] | ['follow'] | ['wander', { outline?: Outline | null } | null];

function fakeCommands() {
	const calls: Call[] = [];
	const done = (): Promise<ActionResult> => Promise.resolve({ outcome: 'completed', reason: null });
	const commands = fromPartial<ResidentCommands>({
		goTo: (point) => { calls.push(['goTo', point]); return done(); },
		follow: () => { calls.push(['follow']); return done(); },
		wander: (area) => { calls.push(['wander', area ?? null]); return done(); },
	});
	return { calls, commands };
}

test('behavior settings parse from the editor and say what is wrong', () => {
	assert.deepEqual(parseBehaviorSettings(''), { behaviorSettings: null, error: null });
	assert.deepEqual(parseBehaviorSettings('{"area":["fork-yard"],"decisionSeconds":{"min":30,"max":60}}').behaviorSettings, { area: ['fork-yard'], decisionSeconds: { min: 30, max: 60 } });
	assert.equal(parseBehaviorSettings('{"speed":2}').error, 'Unknown key "speed"; allowed: radius, homeSpot, route, area, decisionSeconds, greetOnArrival, makesItemsAt');
	assert.equal(parseBehaviorSettings('{"route":[{"target":"the-heap"}]}').error, '"route" must be a list of at least two stops');
	assert.equal(parseBehaviorSettings('{"route":[{"pause":5},{"target":"the-heap"}]}').error, 'Stop 1 needs a "target" or a "point"');
	assert.equal(parseBehaviorSettings('{"homeSpot":{"spotId":"zombie-throne-seat"}}').error, '"homeSpot" needs a "spotId" and an "activityId"');
	assert.equal(parseBehaviorSettings('{"decisionSeconds":{"min":60,"max":30}}').error, '"decisionSeconds" needs a "min" and a "max", in seconds');
	assert.equal(parseBehaviorSettings('{').error, 'Not valid JSON');
});

test('a resident with a home spot starts on it, in its posture, facing the way it faces', () => {
	const start = homeState(fromPartial<Resident>({ behaviorSettings: { homeSpot: { spotId: 'zombie-throne-seat', activityId: 'hold-court' } } }), layout);
	assert.equal(start?.spotId, 'zombie-throne-seat');
	assert.equal(start?.activityId, 'hold-court');
	assert.equal(start?.posture, 'sitting');
	assert.deepEqual(start?.position, { x: 8, y: 0.87, z: 8.5 });
	assert.deepEqual(start?.exitPosition, { x: 8, y: 0, z: 7.9 });
	assert.ok(Math.abs(start?.rotation?.y ?? NaN) < 1e-9);
	assert.equal(homeState(fromPartial<Resident>({ behaviorSettings: { homeSpot: { spotId: 'gone', activityId: 'hold-court' } } }), layout), null);
	assert.equal(homeState(fromPartial<Resident>({ behaviorSettings: { homeSpot: { spotId: 'zombie-throne-seat', activityId: 'dance' } } }), layout), null);
	assert.equal(homeState(fromPartial<Resident>({ behaviorSettings: null }), layout), null);
});

test('a route walks to points, takes spots for their activity, walks to places, and loops', () => {
	assert.deepEqual(routeAction({ point: { x: 1, y: 0, z: 2 } }), { verb: 'go_to_point', point: { x: 1, y: 0, z: 2 } });
	assert.deepEqual(routeAction({ target: 'zombie-throne-seat', activity: 'hold-court' }), { verb: 'use', target: 'zombie-throne-seat', activity: 'hold-court' });
	assert.deepEqual(routeAction({ target: 'pipe-street' }), { verb: 'go_to', target: 'pipe-street' });
	assert.equal(routePause({ target: 'pipe-street', pause: 20 }), 20000);
	assert.equal(routePause({ target: 'pipe-street' }), 5000);
	assert.equal(nextStopIndex(0, [{}, {}, {}]), 1);
	assert.equal(nextStopIndex(2, [{}, {}, {}]), 0);
});

test('a resident with their own pace decides within it, wherever they are', () => {
	const pace = { min: 30, max: 60 };
	assert.equal(idleWait('standing', () => 0, pace), 30000);
	assert.equal(idleWait('sitting', () => 1, pace), 60000);
	assert.equal(idleWait('sitting', () => 0), 20000);
});

test('an area covers its zones and the zones inside them, and an empty area covers everything', () => {
	assert.equal(withinArea(layout, 'fork-garage', ['fork-yard']), true);
	assert.equal(withinArea(layout, 'pipe-street', ['fork-yard']), false);
	assert.equal(withinArea(layout, null, ['fork-yard']), false);
	assert.equal(withinArea(layout, 'pipe-street', []), true);
});

test('a resident who keeps to an area stays inside it on their own and follows the user only when told to', async () => {
	const context = (commands: ResidentCommands, fromUser = false) => fromPartial<Parameters<typeof executeAction>[1]>({ commands, layout, fromUser, area: ['fork-yard'], getFollowTarget: () => ({ x: -10, y: 0, z: 5 }) });

	const { commands, calls } = fakeCommands();
	assert.deepEqual(await executeAction({ verb: 'go_to', target: 'pipe-street' }, context(commands)), { outcome: 'failed', reason: OUTSIDE_AREA });
	assert.deepEqual(await executeAction({ verb: 'go_to', target: 'user' }, context(commands)), { outcome: 'failed', reason: OUTSIDE_AREA });
	assert.deepEqual(await executeAction({ verb: 'follow' }, context(commands)), { outcome: 'failed', reason: OUTSIDE_AREA });
	await executeAction({ verb: 'go_to', target: 'fork-garage' }, context(commands));
	await executeAction({ verb: 'wander' }, context(commands));
	assert.deepEqual(calls.map(([verb]) => verb), ['goTo', 'wander']);
	const [, wandered] = calls;
	assert.ok(wandered?.[0] === 'wander');
	assert.deepEqual(wandered[1]?.outline, yard.outline);

	const told = fakeCommands();
	await executeAction({ verb: 'follow' }, context(told.commands, true));
	assert.deepEqual(told.calls, [['follow']]);
});

test('makesItemsAt must be a list of activity ids', () => {
	assert.equal(parseBehaviorSettings('{"makesItemsAt":"paint"}').error, '"makesItemsAt" must be a list of activity ids');
	assert.equal(parseBehaviorSettings('{"makesItemsAt":[""]}').error, '"makesItemsAt" must be a list of activity ids');
	assert.deepEqual(parseBehaviorSettings('{"makesItemsAt":["paint"]}').behaviorSettings, { makesItemsAt: ['paint'] });
});
