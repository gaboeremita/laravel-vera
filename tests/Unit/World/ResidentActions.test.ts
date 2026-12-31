import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeStep, executeAction } from '../../../resources/js/components/world/residents/residentActions.ts';
import { inTalkingReach } from '../../../resources/js/components/world/residents/talkingReach.ts';
import { fromPartial } from '../fromPartial.ts';
import type { ActionResult, Point, RegionLayout, ResidentAction } from '../../../resources/js/types/world.ts';
import type { ActionTarget, ResidentCommands } from '../../../resources/js/components/world/residents/residentActions.ts';
import type { CurrentPlacement } from '../../../resources/js/components/world/residents/residentStance.ts';

const layout = fromPartial<RegionLayout>({ zones: [{ id: 'bar', entry: { x: 1, y: 0, z: 1 }, private: false, activities: [] }], objects: [] });

/** Carries out an action with only the surroundings the test needs. */
const act = (action: ResidentAction, context: Partial<Parameters<typeof executeAction>[1]>) => executeAction(action, fromPartial(context));

function fakeCommands(outcomes: { goTo?: ActionResult } = {}) {
	const calls: [command: string, detail: unknown][] = [];
	const done = (): Promise<ActionResult> => Promise.resolve({ outcome: 'completed', reason: null });
	const commands = fromPartial<ResidentCommands>({
		goTo: (point) => { calls.push(['goTo', point]); return outcomes.goTo ? Promise.resolve(outcomes.goTo) : done(); },
		pose: (name) => { calls.push(['pose', name]); return done(); },
		hold: (ms) => { calls.push(['hold', ms]); return done(); },
	});
	return Object.assign(commands, { calls });
}

test('a plan runs its steps in order and records each one', async () => {
	const commands = fakeCommands();
	const events: string[] = [];
	const result = await act({
		verb: 'plan',
		target: 'get a drink',
		steps: [
			{ verb: 'go_to', target: 'bar' },
			{ verb: 'do', description: 'mixes a drink', pose: null },
			{ verb: 'pose', target: 'cheers' },
		],
	}, {
		commands,
		layout,
		onStepStart: (step, index, total) => { events.push(`start ${index + 1}/${total} ${describeStep(step)}`); return Promise.resolve(index); },
		onStepEnd: (step, index, stepResult, started) => { events.push(`end ${started} ${stepResult.outcome}`); return Promise.resolve(); },
	});

	assert.deepEqual(result, { outcome: 'completed', reason: null });
	assert.deepEqual(commands.calls.map(([name]) => name), ['goTo', 'hold', 'pose']);
	assert.deepEqual(events, ['start 1/3 go to bar', 'end 0 completed', 'start 2/3 mixes a drink', 'end 1 completed', 'start 3/3 cheers', 'end 2 completed']);
});

test('a plan stops at the first step that fails and says which one', async () => {
	const commands = fakeCommands({ goTo: { outcome: 'failed', reason: 'got stuck on the way' } });
	const result = await act({
		verb: 'plan',
		target: 'get a drink',
		steps: [{ verb: 'go_to', target: 'bar' }, { verb: 'do', description: 'mixes a drink' }],
	}, { commands, layout });

	assert.deepEqual(result, { outcome: 'failed', reason: 'step 1 of 2 (go to bar): got stuck on the way' });
	assert.deepEqual(commands.calls.map(([name]) => name), ['goTo']);
});

test('a narrated step plays its pose, or holds while their narration carries it', async () => {
	const withPose = fakeCommands();
	await act({ verb: 'do', description: 'sings a song', pose: 'sing' }, { commands: withPose, layout });
	assert.deepEqual(withPose.calls.map(([name]) => name), ['pose']);

	const withoutPose = fakeCommands();
	await act({ verb: 'do', description: 'makes tea' }, { commands: withoutPose, layout });
	assert.deepEqual(withoutPose.calls.map(([name]) => name), ['hold']);
});

function talkingCommands(position: Point, { arriveAt }: { arriveAt?: (point: Point) => Point } = {}) {
	const commands = fakeCommands();
	const state = fromPartial<CurrentPlacement>({ position });
	commands.state = () => state;
	commands.approach = (point) => {
		commands.calls.push(['approach', point]);
		state.position = arriveAt ? arriveAt(point) : { x: point.x - 1, y: point.y, z: point.z };
		return Promise.resolve({ outcome: 'completed', reason: null });
	};
	commands.inTalkingReach = (target) => inTalkingReach(state.position, target, () => true);
	commands.faceToward = (point) => { commands.calls.push(['faceToward', point]); };
	return commands;
}

const floors = fromPartial<RegionLayout>({ ...layout, floors: [{ id: 'ground', minY: -1, maxY: 3 }, { id: 'gallery', minY: 3, maxY: 7 }] });

test('talking to someone within reach speaks without walking over', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 });
	const spoken: (string | undefined)[] = [];
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Hey.' }, {
		commands,
		layout,
		getFollowTarget: () => ({ x: 1, y: 0, z: 1 }),
		onSpeak: (action) => { spoken.push(action.line); return Promise.resolve(true); },
	});

	assert.deepEqual(result, { outcome: 'completed', reason: null });
	assert.deepEqual(commands.calls, [['faceToward', { x: 1, y: 0, z: 1 }]]);
	assert.deepEqual(spoken, ['Hey.']);
});

test('talking to a resident across the room walks over first', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 });
	const vera = { x: 8, y: 0, z: 0 };
	const result = await act({ verb: 'talk_to', target: '7', line: 'Vera!' }, {
		commands,
		layout,
		getResidentPosition: (residentId) => (residentId === 7 ? vera : null),
		onSpeak: () => Promise.resolve(true),
	});

	assert.equal(result.outcome, 'completed');
	assert.deepEqual(commands.calls.map(([name]) => name), ['approach', 'faceToward']);
});

test('someone right above on another floor is not within reach', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 }, { arriveAt: () => ({ x: 0, y: 0, z: 0 }) });
	const spoken: (string | undefined)[] = [];
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Up there?' }, {
		commands,
		layout: floors,
		getFollowTarget: () => ({ x: 0.5, y: 4, z: 0 }),
		onSpeak: (action) => { spoken.push(action.line); return Promise.resolve(true); },
	});

	assert.deepEqual(result, { outcome: 'failed', reason: 'could not reach the user' });
	assert.deepEqual(spoken, []);
	assert.equal(commands.calls.filter(([name]) => name === 'approach').length, 3);
});

test('a resident follows someone who moved while they walked over', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 });
	const spots = [{ x: 10, y: 0, z: 0 }, { x: 20, y: 0, z: 0 }, { x: 20, y: 0, z: 0 }];
	let seen = 0;
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Wait up.' }, {
		commands,
		layout,
		getFollowTarget: () => spots[Math.min(seen++, spots.length - 1)] ?? null,
		onSpeak: () => Promise.resolve(true),
	});

	assert.equal(result.outcome, 'completed');
	assert.deepEqual(commands.calls.filter(([name]) => name === 'approach').map(([, point]) => (point as Point).x), [10, 20]);
});

test('talking fails when what the resident says cannot be delivered', async () => {
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Hey.' }, {
		commands: talkingCommands({ x: 0, y: 0, z: 0 }),
		layout,
		getFollowTarget: () => ({ x: 1, y: 0, z: 0 }),
		onSpeak: () => Promise.resolve(false),
	});

	assert.deepEqual(result, { outcome: 'failed', reason: 'could not start talking' });
});

test('talking to someone who cannot be found fails', async () => {
	const result = await act({ verb: 'talk_to', target: '9', line: 'Hello?' }, { commands: talkingCommands({ x: 0, y: 0, z: 0 }), layout, getResidentPosition: () => null });

	assert.equal(result.outcome, 'failed');
});

test('a resident stays away while another resident has claimed the user', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 });
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Hey.' }, {
		commands,
		layout,
		getFollowTarget: () => ({ x: 8, y: 0, z: 0 }),
		claimTarget: () => false,
		onSpeak: () => Promise.resolve(true),
	});

	assert.deepEqual(result, { outcome: 'failed', reason: 'the user is busy' });
	assert.deepEqual(commands.calls, []);
});

test('a resident lets go of the user when they cannot reach them', async () => {
	let released = 0;
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Hey.' }, {
		commands: talkingCommands({ x: 0, y: 0, z: 0 }, { arriveAt: () => ({ x: 0, y: 0, z: 0 }) }),
		layout,
		getFollowTarget: () => ({ x: 8, y: 0, z: 0 }),
		claimTarget: () => true,
		releaseTarget: () => { released++; },
		onSpeak: () => Promise.resolve(true),
	});

	assert.equal(result.outcome, 'failed');
	assert.equal(released, 1);
});

test('a resident keeps their claim on the user once they have spoken', async () => {
	let released = 0;
	const result = await act({ verb: 'talk_to', target: 'user', line: 'Hey.' }, {
		commands: talkingCommands({ x: 0, y: 0, z: 0 }),
		layout,
		getFollowTarget: () => ({ x: 1, y: 0, z: 0 }),
		claimTarget: () => true,
		releaseTarget: () => { released++; },
		onSpeak: () => Promise.resolve(true),
	});

	assert.equal(result.outcome, 'completed');
	assert.equal(released, 0);
});

test('a resident leaves another alone who is already busy', async () => {
	const commands = talkingCommands({ x: 0, y: 0, z: 0 });
	const claimed: ActionTarget[] = [];
	const result = await act({ verb: 'talk_to', target: '7', line: 'Vera?' }, {
		commands,
		layout,
		getResidentPosition: () => ({ x: 8, y: 0, z: 0 }),
		claimTarget: (target) => { claimed.push(target); return false; },
		onSpeak: () => Promise.resolve(true),
	});

	assert.deepEqual(result, { outcome: 'failed', reason: 'they are busy' });
	assert.deepEqual(claimed, ['7']);
	assert.deepEqual(commands.calls, []);
});

test('a resident lets go of another once their conversation has started', async () => {
	const released: ActionTarget[] = [];
	const result = await act({ verb: 'talk_to', target: '7', line: 'Vera!' }, {
		commands: talkingCommands({ x: 0, y: 0, z: 0 }),
		layout,
		getResidentPosition: () => ({ x: 1, y: 0, z: 0 }),
		claimTarget: () => true,
		releaseTarget: (target) => { released.push(target); },
		onSpeak: () => Promise.resolve(true),
	});

	assert.equal(result.outcome, 'completed');
	assert.deepEqual(released, ['7']);
});

test('a resident who turns out busy on arrival fails with the reason given', async () => {
	const result = await act({ verb: 'talk_to', target: '7', line: 'Vera!' }, {
		commands: talkingCommands({ x: 0, y: 0, z: 0 }),
		layout,
		getResidentPosition: () => ({ x: 1, y: 0, z: 0 }),
		onSpeak: () => Promise.resolve('they are busy'),
	});

	assert.deepEqual(result, { outcome: 'failed', reason: 'they are busy' });
});

test('a resident keeps out of a private place on their own unless it is open to them, and goes in when the user asks', async () => {
	const privateLayout = fromPartial<RegionLayout>({
		zones: [{ id: 'hideout', entry: { x: 4, y: 0, z: 4 }, parentId: null, private: true, accessTags: ['deprecated'], activities: [] }],
		objects: [],
	});

	const outsider = fakeCommands();
	const refused = await act({ verb: 'go_to', target: 'hideout' }, { commands: outsider, layout: privateLayout, fromUser: false, zoneAccess: { tags: [], zones: [] } });
	assert.deepEqual(refused, { outcome: 'failed', reason: 'that is a private place' });
	assert.equal(outsider.calls.length, 0);

	const member = fakeCommands();
	const entered = await act({ verb: 'go_to', target: 'hideout' }, { commands: member, layout: privateLayout, fromUser: false, zoneAccess: { tags: ['deprecated'], zones: [] } });
	assert.equal(entered.outcome, 'completed');

	const asked = fakeCommands();
	const sent = await act({ verb: 'go_to', target: 'hideout' }, { commands: asked, layout: privateLayout, fromUser: true });
	assert.equal(sent.outcome, 'completed');
});
