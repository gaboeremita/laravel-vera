import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contextLineFor, objectCard, purchaseOf, zoneCard } from '../../../resources/js/components/world/activities/activityCard.ts';
import { activityKind, nearestFreeSpot, stepBeforeActivity } from '../../../resources/js/components/world/activities/playerActivities.ts';
import { fromPartial } from '../fromPartial.ts';
import type { Activity, ActivityTerms, Floor, Inventory, OccupiedSpots, RegionLayout, Resident, Spot, WorldObject, Zone } from '../../../resources/js/types/world.ts';
import type { ObjectActivityRow } from '../../../resources/js/components/world/activities/activityCard.ts';

const spot = (id: string, x: number, activities = ['sit']) => fromPartial<Spot>({ id, approach: { x, y: 0, z: 0 }, activities: activities.map((activityId) => ({ id: activityId })) });
const counter = fromPartial<WorldObject>({ spots: [spot('stool-1', 0), spot('stool-2', 2), spot('stool-3', 4), spot('back', 1, ['mix'])] });

test('the nearest free spot offering the activity is chosen', () => {
	assert.equal(nearestFreeSpot(counter, 'sit', new Map(), { x: 3.8, z: 0 })?.id, 'stool-3');
	assert.equal(nearestFreeSpot(counter, 'sit', new Map([['stool-3', [4]]]), { x: 3.8, z: 0 })?.id, 'stool-2');
	assert.equal(nearestFreeSpot(counter, 'mix', new Map(), { x: 3.8, z: 0 })?.id, 'back');
});

test('a spot the user already holds counts as free for them', () => {
	assert.equal(nearestFreeSpot(counter, 'sit', new Map([['stool-3', ['user']]]), { x: 3.8, z: 0 })?.id, 'stool-3');
});

test('no spot is chosen when every one is taken', () => {
	const occupied = new Map([['stool-1', [1]], ['stool-2', [2]], ['stool-3', [3]]]);
	assert.equal(nearestFreeSpot(counter, 'sit', occupied, { x: 0, z: 0 }), null);
});

test('a shared spot with room left is chosen until it is full', () => {
	const bed = fromPartial<WorldObject>({ spots: [{ ...spot('bed-left', 0, ['lie-down']), capacity: 2 }] });
	assert.equal(nearestFreeSpot(bed, 'lie-down', new Map([['bed-left', [7]]]), { x: 0, z: 0 })?.id, 'bed-left');
	assert.equal(nearestFreeSpot(bed, 'lie-down', new Map([['bed-left', [7, 8]]]), { x: 0, z: 0 }), null);
});

test('activities are resting, standing or zone activities', () => {
	assert.equal(activityKind({ posture: 'sitting' }, false), 'resting');
	assert.equal(activityKind({ posture: 'lying' }, false), 'resting');
	assert.equal(activityKind({ posture: 'reclining' }, false), 'resting');
	assert.equal(activityKind({ posture: null }, false), 'standing');
	assert.equal(activityKind({ posture: null }, true), 'zone');
});

const TICKET = 4;
const arcade = fromPartial<Zone>({ id: 'arcade', name: 'Arcade', floorId: 'ground', parentId: null, description: 'Rows of cabinets.', activities: [{ id: 'look', name: 'Look around' }] });
const booth = fromPartial<Zone>({ id: 'booth', name: 'Booth', floorId: 'ground', parentId: 'arcade' });
const groundFloor = fromPartial<Floor>({ id: 'ground', name: 'Ground floor' });
const layout = fromPartial<RegionLayout>({
	floors: [groundFloor, { id: 'upper', name: 'Upper floor' }],
	zones: [arcade, booth],
});
const ride: Activity = { id: 'ride', name: 'Ride the machine', posture: 'sitting', pose: null };
const buyTicket: Activity = { id: 'buy-ticket', name: 'Buy a ticket', posture: null, pose: null };
const machine = fromPartial<WorldObject>({ id: 'machine', name: 'Machine', zoneId: 'booth', description: 'It hums.', spots: [{ id: 'seat', approach: { x: 0, y: 0, z: 0 }, activities: [ride, buyTicket] }] });
const items = { [TICKET]: { name: 'Ticket', cardImageUrl: null } };
const rideTerms = fromPartial<ActivityTerms>({ objectId: 'machine', activityId: 'ride', vendorResidentId: 8, items, responses: [{ condition: { has: { item: TICKET, atLeast: 1 } }, effects: [{ type: 'takeItems', items: [{ itemId: TICKET, quantity: 1 }] }] }] });
const ticketTerms = fromPartial<ActivityTerms>({ objectId: 'machine', activityId: 'buy-ticket', items, responses: [{ condition: null, effects: [{ type: 'takeCredits', amount: 5 }, { type: 'giveItems', items: [{ itemId: TICKET, quantity: 1 }] }] }] });
const holding = (credits: number | null, ...itemIds: number[]) => fromPartial<Inventory>({ credits, items: itemIds.map((itemId) => ({ itemId, quantity: 1 })) });
const cardFor = (inventory: Inventory, occupancy: OccupiedSpots = new Map()) => objectCard(machine, { layout, takeable: [{ itemId: 9, name: 'Coin', quantity: 3, cardImageUrl: null }], activityTerms: [rideTerms, ticketTerms], inventory, objectState: undefined, occupancy, residentNames: new Map([[8, 'Iris']]) });
const activityRowsFor = (inventory: Inventory, occupancy?: OccupiedSpots) => cardFor(inventory, occupancy).rows.filter((row) => row.kind === 'activity');

test('a zone is placed by the zones around it and its floor', () => {
	assert.equal(contextLineFor(layout, booth), 'Arcade · Ground floor');
	assert.equal(contextLineFor(layout, booth, { includeZone: true }), 'Arcade · Booth · Ground floor');
	assert.equal(contextLineFor({ ...layout, floors: [groundFloor] }, booth), 'Arcade');
	assert.equal(contextLineFor(layout, null), '');
});

test('an object card lists its activities with their terms, then what can be taken', () => {
	const card = cardFor(holding(10));
	assert.equal(card.contextLine, 'Arcade · Booth · Ground floor');
	assert.deepEqual(card.rows.map((row) => (row.kind === 'take' ? { id: row.id, availability: row.availability } : { id: row.id, price: row.price, requires: row.requires, availability: row.availability })), [
		{ id: 'ride', price: null, requires: 'Ticket', availability: 'FREE' },
		{ id: 'buy-ticket', price: '5 CR', requires: null, availability: 'FREE' },
		{ id: 'take:9', availability: '×3' },
	]);
});

test('an object card names who holds its spot', () => {
	const [byResident] = activityRowsFor(holding(10), new Map([['seat', [8]]]));
	assert.deepEqual([byResident?.availability, byResident?.taken], ['TAKEN · IRIS', true]);
	const [byUser] = activityRowsFor(holding(10), new Map([['seat', ['user']]]));
	assert.deepEqual([byUser?.availability, byUser?.taken], ['IN USE · YOU', false]);
});

test('a zone card lists what can be done anywhere in the zone', () => {
	const card = zoneCard(arcade, layout);
	assert.deepEqual([card.title, card.contextLine, card.rows.map((row) => row.id)], ['Arcade', 'Ground floor', ['look']]);
	assert.deepEqual(zoneCard(booth, layout).rows, []);
});

test('a purchase says what it costs, what it gives and whether the player can pay', () => {
	const ticketRow = (inventory: Inventory) => {
		const row = activityRowsFor(inventory)[1];
		assert.ok(row);
		return row;
	};
	const purchase = purchaseOf(machine, ticketRow(holding(10)), holding(10));
	assert.deepEqual([purchase.credits, purchase.gives.map((item) => item.name), purchase.affordable], [5, ['Ticket'], true]);
	assert.equal(purchaseOf(machine, ticketRow(holding(3)), holding(3)).affordable, false);
	assert.equal(purchaseOf(machine, ticketRow(holding(null)), holding(null)).affordable, true);
});

interface Progress {
	inventory?: Inventory;
	vendorIsClose?: boolean;
	terms?: Partial<ObjectActivityRow>;
	attempt?: string | null;
	isConfirmed?: boolean;
}

test('an activity with terms goes through its vendor, what it needs, how it is done and its price before it is paid', () => {
	const stepFor = (activityId: string, { inventory = holding(10), vendorIsClose = false, terms = {}, ...progress }: Progress = {}) => {
		const rows = activityRowsFor(inventory).map((row) => ({ ...row, ...terms }));
		const row = rows.find(({ id }) => id === activityId);
		assert.ok(row);
		const step = stepBeforeActivity({ rows, row, inventory, findVendor: (asked) => (vendorIsClose && asked?.vendorResidentId ? fromPartial<Resident>({ id: asked.vendorResidentId }) : null), isConfirmed: false, ...progress });
		return [step.kind, 'row' in step ? step.row.id : null];
	};
	assert.deepEqual(stepFor('ride', { vendorIsClose: true }), ['talk', 'ride']);
	assert.deepEqual(stepFor('ride'), ['buy', 'buy-ticket']);
	assert.deepEqual(stepFor('ride', { inventory: holding(10, TICKET) }), ['pay', null]);
	assert.deepEqual(stepFor('buy-ticket'), ['confirm', null]);
	assert.deepEqual(stepFor('buy-ticket', { isConfirmed: true }), ['pay', null]);
	assert.deepEqual(stepFor('buy-ticket', { terms: { needsAttempt: true } }), ['attempt', null]);
	assert.deepEqual(stepFor('buy-ticket', { terms: { needsAttempt: true }, attempt: null }), ['confirm', null]);
});
