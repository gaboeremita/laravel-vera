import type { ActivityResponse, ActivityTerms, Condition, ExchangedItem, Inventory, ItemQuantity, ResponseEffect } from '../../types/world.ts';

type Held = Pick<Inventory, 'credits'> & { items: ItemQuantity[] };

/** What the client knows of the session when it guesses a response. */
interface KnownState {
	inventory: Held | null;
	objectState?: Record<string, unknown> | null;
}

type Terms = Pick<ActivityTerms, 'responses' | 'items'>;

/**
 * Reading an activity's responses on the player's side. The server decides
 * which response runs; these only guess it from what the client knows, to
 * show the price and what changes hands before the player commits.
 */

/** Whether the player holds an item, in at least that quantity; a null quantity never runs out. */
export function holdsItem(inventory: Held | null | undefined, itemId: number | null, atLeast: number | null = 1): boolean {
	const held = (inventory?.items ?? []).find((item) => item.itemId === itemId);
	return !!held && (held.quantity === null || held.quantity >= (atLeast ?? 0));
}

/** Whether the condition may hold: leaves the client cannot read count as met. */
export function mayHold(condition: Condition | null, known: KnownState): boolean {
	if (!condition) return true;
	const { inventory, objectState } = known;
	if ('all' in condition) return condition.all.every((child) => mayHold(child, known));
	if ('any' in condition) return condition.any.some((child) => mayHold(child, known));
	if ('not' in condition) return !definitelyHolds(condition.not, known);
	if ('has' in condition) return holdsItem(inventory, condition.has.item, condition.has.atLeast ?? 1);
	if ('credits' in condition) return inventory?.credits === null || (inventory?.credits ?? 0) >= (condition.credits.atLeast ?? 0);
	if ('objectState' in condition) return !!objectState?.[condition.objectState];
	return true;
}

function definitelyHolds(condition: Condition | null, known: KnownState): boolean {
	if (!condition) return true;
	if ('all' in condition) return condition.all.every((child) => definitelyHolds(child, known));
	if ('any' in condition) return condition.any.some((child) => definitelyHolds(child, known));
	if ('not' in condition) return !mayHold(condition.not, known);
	if ('has' in condition || 'credits' in condition || 'objectState' in condition) return mayHold(condition, known);
	return false;
}

/** The first response that may run, or null when none can. */
export function likelyResponse(terms: Terms | null | undefined, known: KnownState): ActivityResponse | null {
	return (terms?.responses ?? []).find((response) => mayHold(response.condition, known)) ?? null;
}

function itemsOf(terms: Terms | null, response: ActivityResponse | null | undefined, type: 'takeItems' | 'giveItems'): ExchangedItem[] {
	return (response?.effects ?? [])
		.filter((effect): effect is Extract<ResponseEffect, { items: ItemQuantity[] }> => effect.type === type)
		.flatMap((effect) => effect.items)
		.map((entry) => ({ ...entry, name: terms?.items?.[entry.itemId]?.name ?? 'Item', cardImageUrl: terms?.items?.[entry.itemId]?.cardImageUrl ?? null }));
}

/** The credits the response charges the player. */
export function responsePrice(response: ActivityResponse | null | undefined): number {
	return (response?.effects ?? []).reduce((total, effect) => (effect.type === 'takeCredits' ? total + effect.amount : total), 0);
}

/** The items the response takes from the player, with names and pictures from the terms. */
export function responseTakes(terms: Terms | null, response: ActivityResponse | null | undefined): ExchangedItem[] {
	return itemsOf(terms, response, 'takeItems');
}

/** The items the response hands the player, with names and pictures from the terms. */
export function responseGives(terms: Terms | null, response: ActivityResponse | null | undefined): ExchangedItem[] {
	return itemsOf(terms, response, 'giveItems');
}

/** Whether any response hands the player the item. */
export function givesItem(terms: Terms | null | undefined, itemId: number): boolean {
	return !!terms && terms.responses.some((response) => responseGives(terms, response).some((entry) => entry.itemId === itemId));
}

/** The items the first response's condition asks the player to hold, as it or among the conditions that must all be met. */
export function requiredItemIds(terms: Terms | null | undefined): (number | null)[] {
	const condition = terms?.responses?.[0]?.condition;
	if (!condition) return [];
	const leaves = 'all' in condition ? condition.all : [condition];
	return leaves.flatMap((leaf) => (leaf && 'has' in leaf ? [leaf.has.item] : []));
}

/** Whether a response asks the narrator, so the player says or does something first. */
export function needsAttempt(terms: Terms | null | undefined): boolean {
	const asksNarrator = (condition: Condition | null): boolean => {
		if (!condition) return false;
		if ('all' in condition) return condition.all.some(asksNarrator);
		if ('any' in condition) return condition.any.some(asksNarrator);
		return 'narrator' in condition;
	};
	return (terms?.responses ?? []).some((response) => asksNarrator(response.condition));
}

function opens(terms: Pick<ActivityTerms, 'responses'>) {
	return terms.responses.some((response) => response.effects.some((effect) => effect.type === 'makePassable'));
}

/** The objects that start out blocking the player: those with a response that makes them passable. */
export function blockingObjectIds(activityTerms: ActivityTerms[] | null | undefined): Set<string> {
	return new Set((activityTerms ?? []).filter(opens).map((terms) => terms.objectId));
}

/** The activity of the object with a response that makes it passable, or null when it has none. */
export function openingActivityId(activityTerms: ActivityTerms[] | null | undefined, objectId: string): string | null {
	return (activityTerms ?? []).find((terms) => terms.objectId === objectId && opens(terms))?.activityId ?? null;
}
