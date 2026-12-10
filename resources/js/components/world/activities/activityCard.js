import { formatAmount } from '../inventory/inventoryChanges.js';
import { spotAvailability } from '../navigation/objectFocus.js';
import { zoneChain } from '../navigation/worldLocation.js';
import { holdsItem, likelyResponse, needsAttempt, requiredItemIds, responseGives, responsePrice, responseTakes } from '../../../utils/world/activityResponses.js';

/** The zones around a zone, or the zone itself with them, then its floor when the region has several, joined for a context line. */
export function contextLineFor(layout, zone, { includeZone = false } = {}) {
	if (!zone) return '';
	const chain = zoneChain(layout, zone);
	const parts = (includeZone ? chain : chain.slice(0, -1)).map((ancestor) => ancestor.name);
	const floors = layout.floors ?? [];
	const floor = floors.length > 1 ? floors.find((candidate) => candidate.id === zone.floorId) : null;
	return [...parts, ...(floor ? [floor.name] : [])].join(' · ');
}

function availabilityText({ free, total, takenBy }) {
	if (total === 1) {
		if (free === 1) return 'FREE';
		return takenBy[0] === 'YOU' ? 'IN USE · YOU' : `TAKEN · ${takenBy[0].toUpperCase()}`;
	}
	if (free > 0) return `${free} OF ${total} FREE`;
	return takenBy.includes('YOU') ? 'IN USE · YOU' : `ALL ${total} TAKEN`;
}

function activityRow(object, activity, { activityTerms, inventory, objectState, occupancy, residentNames }) {
	const availability = spotAvailability(object, activity.id, occupancy, residentNames);
	const terms = activityTerms.find((candidate) => candidate.objectId === object.id && candidate.activityId === activity.id) ?? null;
	const response = terms ? likelyResponse(terms, { inventory, objectState }) : null;
	const price = responsePrice(response);
	const requiredItemId = terms ? requiredItemIds(terms)[0] : undefined;
	return {
		id: activity.id,
		kind: 'activity',
		activity,
		name: activity.name,
		posture: activity.posture ?? 'standing',
		availability: availabilityText(availability),
		taken: availability.free === 0 && !availability.takenBy.includes('YOU'),
		terms,
		response,
		price: price > 0 ? `${price} CR` : null,
		requires: terms?.items?.[requiredItemId]?.name ?? null,
		needsAttempt: needsAttempt(terms),
	};
}

/** One row for each activity an object's spots offer, with who is at it and what it asks of the player. */
export function activityRows(object, details) {
	const activities = new Map(object.spots.flatMap((spot) => spot.activities).map((activity) => [activity.id, activity]));
	return [...activities.values()].map((activity) => activityRow(object, activity, details));
}

/** The card of an object: its activities, then what can be taken from it. */
export function objectCard(object, { layout, takeable, ...details }) {
	const zone = layout.zones?.find((candidate) => candidate.id === object.zoneId) ?? null;
	return {
		kind: 'object',
		title: object.name,
		contextLine: contextLineFor(layout, zone, { includeZone: true }),
		description: object.description,
		rows: [
			...activityRows(object, details),
			...takeable.map((item) => ({ id: `take:${item.itemId}`, kind: 'take', name: `Take ${item.name}`, item, availability: `×${formatAmount(item.quantity)}` })),
		],
	};
}

/** The card of the zone the player is in, with what can be done anywhere in it. */
export function zoneCard(zone, layout) {
	return {
		kind: 'zone',
		title: zone.name,
		contextLine: contextLineFor(layout, zone),
		description: zone.description,
		rows: (zone.activities ?? []).map((activity) => ({ id: activity.id, kind: 'activity', activity, name: activity.name, posture: activity.posture ?? 'standing', availability: null })),
	};
}

/** What the response the player is likely to get asks of them, shaped like a character's request. */
export function purchaseOf(object, { id, name, terms, response }, inventory) {
	const credits = responsePrice(response);
	const items = responseTakes(terms, response);
	const canPay = inventory?.credits === null || (inventory?.credits ?? 0) >= credits;
	return {
		id: `${object.id}:${id}`,
		askedBy: object.name,
		credits,
		items,
		gives: responseGives(terms, response),
		reason: name,
		affordable: response !== null && canPay && items.every((item) => holdsItem(inventory, item.itemId, item.quantity)),
	};
}
