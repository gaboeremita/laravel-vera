import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAmount, inventoryChangeEntries, inventoryChanges, isReceivedMadeItem } from '../../../resources/js/components/world/inventory/inventoryChanges.ts';
import { fromPartial } from '../fromPartial.ts';
import type { Inventory, InventoryItem } from '../../../resources/js/types/world.ts';

const inventory = (credits: number, items: [itemId: number, name: string, quantity: number][]) => fromPartial<Inventory>({ credits, items: items.map(([itemId, name, quantity]) => ({ itemId, name, quantity })) });

test('lists credit and item changes, credits first and items by name', () => {
	const before = inventory(100, [[1, 'Iron key', 1], [2, 'Bread', 1]]);
	const after = inventory(70, [[2, 'Bread', 3], [3, 'Apple', 1]]);
	assert.deepEqual(inventoryChanges(before, after), ['-30 credits', '+1 Apple', '+2 Bread', '-1 Iron key']);
});

test('reports nothing when nothing changed or an inventory is missing', () => {
	const same = inventory(5, [[1, 'Bread', 2]]);
	assert.deepEqual(inventoryChanges(same, inventory(5, [[1, 'Bread', 2]])), []);
	assert.deepEqual(inventoryChanges(null, same), []);
});

test('shows unlimited amounts as ∞', () => {
	assert.equal(formatAmount(null), '∞');
	assert.equal(formatAmount(1200), (1200).toLocaleString());
});

test('turns the server changes into short lines', async () => {
	const { changeLines } = await import('../../../resources/js/components/world/inventory/inventoryChanges.ts');
	assert.deepEqual(changeLines({ credits: -5, items: [{ itemId: 1, name: 'Drink', delta: 1 }] }), ['-5 credits', '+1 Drink']);
	assert.deepEqual(changeLines(null), []);
});

test('carries each changed item\'s image and sound', async () => {
	const { inventoryChangeEntries } = await import('../../../resources/js/components/world/inventory/inventoryChanges.ts');
	const tacos = fromPartial<InventoryItem>({ itemId: 7, name: 'Order of tacos al pastor', quantity: 1, cardImageUrl: '/tacos.png', soundUrl: '/sounds/abc.wav', soundHash: 'abc' });
	const [entry] = inventoryChangeEntries({ credits: 0, items: [] }, { credits: 0, items: [tacos] });
	assert.deepEqual(entry, { text: '+1 Order of tacos al pastor', delta: 1, imageUrl: '/tacos.png', sound: { url: '/sounds/abc.wav', hash: 'abc' }, item: tacos });
});

test('picking a vendor\'s item asks for one of it', async () => {
	const { askForLine } = await import('../../../resources/js/components/world/inventory/inventoryChanges.ts');
	assert.equal(askForLine({ name: 'Order of tacos al pastor' }), '*asks for an order of tacos al pastor*');
	assert.equal(askForLine({ name: 'Canned coffee' }), '*asks for a canned coffee*');
});

test('only receiving something a resident made opens its card', () => {
	const painting = fromPartial<InventoryItem>({ itemId: 3, name: 'Harbour at Dusk', quantity: 1, madeBy: 'Dither', cardImageUrl: '/harbour.png' });
	const bread = fromPartial<InventoryItem>({ itemId: 2, name: 'Bread', quantity: 1, madeBy: null });
	const received = inventoryChangeEntries({ credits: 0, items: [] }, { credits: 5, items: [painting, bread] });
	assert.deepEqual(received.filter(isReceivedMadeItem).map((entry) => entry.item), [painting]);

	const givenAway = inventoryChangeEntries({ credits: 0, items: [painting] }, { credits: 0, items: [] });
	assert.equal(givenAway.some(isReceivedMadeItem), false);
});
