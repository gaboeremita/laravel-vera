import type { Posture } from '../../../types/assistants.ts';
import type { Activity, ActivityResponse, ActivityTerms, ExchangedItem, HandoverRequest, Inventory, ObjectState, OccupiedSpots, RegionLayout, WorldObject, Zone } from '../../../types/world.ts';
import { formatAmount } from '../../../utils/world/inventoryChanges.ts';
import { spotAvailability } from '../navigation/objectFocus.ts';
import type { SpotAvailability } from '../navigation/objectFocus.ts';
import { zoneChain } from '../navigation/worldLocation.ts';
import { holdsItem, likelyResponse, needsAttempt, requiredItemIds, responseGives, responsePrice, responseTakes } from '../../../utils/world/activityResponses.ts';

/** What an activity's row needs to know of the session. */
interface ActivityDetails {
	activityTerms: ActivityTerms[];
	inventory: Inventory | null;
	objectState?: ObjectState | null;
	occupancy: OccupiedSpots;
	residentNames: Map<number, string>;
}

interface ObjectCardDetails extends ActivityDetails {
	layout: RegionLayout;
	takeable: ExchangedItem[];
}

/** An activity that can be done anywhere in a zone. */
export interface ZoneActivityRow {
	id: string;
	kind: 'activity';
	activity: Activity;
	name: string;
	posture: Posture;
	availability: null;
}

/** An activity of an object, with who is at it, what it asks of the player and the response they are likely to get. */
export interface ObjectActivityRow extends Omit<ZoneActivityRow, 'availability'> {
	availability: string;
	taken: boolean;
	terms: ActivityTerms | null;
	response: ActivityResponse | null;
	price: string | null;
	requires: string | null;
	needsAttempt: boolean;
}

export interface TakeRow {
	id: string;
	kind: 'take';
	name: string;
	item: ExchangedItem;
	availability: string;
}

interface CardHeading {
	title: string;
	contextLine: string;
	description: string;
}

export interface ObjectCard extends CardHeading {
	kind: 'object';
	rows: (ObjectActivityRow | TakeRow)[];
}

export interface ZoneCard extends CardHeading {
	kind: 'zone';
	rows: ZoneActivityRow[];
}

/** What an activity asks of the player before it starts, shaped like a character's request. */
export interface Purchase extends Omit<HandoverRequest, 'id'> {
	id: string;
	gives: ExchangedItem[];
}

/** The zones around a zone, or the zone itself with them, then its floor when the region has several, joined for a context line. */
export function contextLineFor(layout: RegionLayout, zone: Zone | null, { includeZone = false }: { includeZone?: boolean } = {}): string {
	if (!zone) return '';
	const chain = zoneChain(layout, zone);
	const parts = (includeZone ? chain : chain.slice(0, -1)).map((ancestor) => ancestor.name);
	const floors = layout.floors ?? [];
	const floor = floors.length > 1 ? floors.find((candidate) => candidate.id === zone.floorId) : null;
	return [...parts, ...(floor ? [floor.name] : [])].join(' · ');
}

function availabilityText({ free, total, takenBy }: SpotAvailability) {
	const [holder = 'SOMEONE'] = takenBy;
	if (total === 1) {
		if (free === 1) return 'FREE';
		return holder === 'YOU' ? 'IN USE · YOU' : `TAKEN · ${holder.toUpperCase()}`;
	}
	if (free > 0) return `${free} OF ${total} FREE`;
	return takenBy.includes('YOU') ? 'IN USE · YOU' : `ALL ${total} TAKEN`;
}

function activityRow(object: WorldObject, activity: Activity, { activityTerms, inventory, objectState, occupancy, residentNames }: ActivityDetails): ObjectActivityRow {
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
		requires: typeof requiredItemId === 'number' ? terms?.items?.[requiredItemId]?.name ?? null : null,
		needsAttempt: needsAttempt(terms),
	};
}

/** One row for each activity an object's spots offer, with who is at it and what it asks of the player. */
export function activityRows(object: WorldObject, details: ActivityDetails): ObjectActivityRow[] {
	const activities = new Map(object.spots.flatMap((spot) => spot.activities).map((activity) => [activity.id, activity]));
	return [...activities.values()].map((activity) => activityRow(object, activity, details));
}

/** The card of an object: its activities, then what can be taken from it. */
export function objectCard(object: WorldObject, { layout, takeable, ...details }: ObjectCardDetails): ObjectCard {
	const zone = layout.zones?.find((candidate) => candidate.id === object.zoneId) ?? null;
	return {
		kind: 'object',
		title: object.name,
		contextLine: contextLineFor(layout, zone, { includeZone: true }),
		description: object.description,
		rows: [
			...activityRows(object, details),
			...takeable.map((item): TakeRow => ({ id: `take:${item.itemId}`, kind: 'take', name: `Take ${item.name}`, item, availability: `×${formatAmount(item.quantity)}` })),
		],
	};
}

/** The card of the zone the player is in, with what can be done anywhere in it. */
export function zoneCard(zone: Zone, layout: RegionLayout): ZoneCard {
	return {
		kind: 'zone',
		title: zone.name,
		contextLine: contextLineFor(layout, zone),
		description: zone.description,
		rows: (zone.activities ?? []).map((activity) => ({ id: activity.id, kind: 'activity', activity, name: activity.name, posture: activity.posture ?? 'standing', availability: null })),
	};
}

/** What the response the player is likely to get asks of them, shaped like a character's request. */
export function purchaseOf(object: WorldObject, { id, name, terms, response }: ObjectActivityRow, inventory: Inventory | null): Purchase {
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
