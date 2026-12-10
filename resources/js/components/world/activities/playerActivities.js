import { RESTING_POSTURES } from '../navigation/playerPostures.js';
import { hasRoomFor } from '../navigation/spotOccupancy.js';
import { givesItem, holdsItem, requiredItemIds, responsePrice } from '../../../utils/world/activityResponses.js';

/** The nearest spot of the object offering the activity that has room for the user or is already theirs. */
export function nearestFreeSpot(object, activityId, occupiedSpots, foot) {
	let nearest = null;
	let nearestDistance = Infinity;
	for (const spot of object.spots) {
		if (!spot.activities.some((activity) => activity.id === activityId)) continue;
		if (!hasRoomFor(occupiedSpots, spot, 'user')) continue;
		const distance = Math.hypot(spot.approach.x - foot.x, spot.approach.z - foot.z);
		if (distance < nearestDistance) {
			nearest = spot;
			nearestDistance = distance;
		}
	}
	return nearest;
}

export function activityKind(activity, fromZone) {
	if (fromZone) return 'zone';
	return RESTING_POSTURES.includes(activity.posture) ? 'resting' : 'standing';
}

/**
 * What has to happen before the player can do an activity with terms: talk to
 * its vendor when they are close (`talk`), buy something it needs that the
 * same object sells (`buy`), say how they go about it (`attempt`) or agree to
 * its price (`confirm`). `pay` means nothing is left but to send it to the
 * server. `attempt` is undefined until the player was asked for one.
 */
export function stepBeforeActivity({ rows, row, inventory, findVendor, attempt, isConfirmed }) {
	const vendor = findVendor(row.terms);
	if (vendor) return { kind: 'talk', vendor, row };

	const missingItemId = requiredItemIds(row.terms).find((itemId) => !holdsItem(inventory, itemId));
	const supplier = missingItemId !== undefined ? rows.find((candidate) => candidate.terms && givesItem(candidate.terms, missingItemId)) : null;
	if (supplier) {
		const supplierVendor = findVendor(supplier.terms);
		return supplierVendor ? { kind: 'talk', vendor: supplierVendor, row: supplier } : { kind: 'buy', row: supplier };
	}
	if (row.needsAttempt && attempt === undefined) return { kind: 'attempt' };
	if (responsePrice(row.response) > 0 && !isConfirmed) return { kind: 'confirm' };
	return { kind: 'pay' };
}
