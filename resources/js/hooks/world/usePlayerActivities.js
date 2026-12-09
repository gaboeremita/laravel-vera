import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api } from '../../utils/api.js';
import { isTypingTarget } from '../../components/world/navigation/keyboardFocus.js';
import { actionLine, getUpLine, observationGetUpLine, observationLine } from '../../components/world/residents/activityLines.js';
import { spotAvailability } from '../../components/world/navigation/objectFocus.js';
import { selectOnlookers } from '../../components/world/residents/onlookers.js';
import { activityKind, nearestFreeSpot } from '../../components/world/activities/playerActivities.js';
import { claimSpot, holderUnder, releaseAllSpots, releaseSpot as releaseHeldSpot, stackTier } from '../../components/world/navigation/spotOccupancy.js';
import { floorAt, zoneChain } from '../../components/world/navigation/worldLocation.js';
import { formatAmount } from '../../components/world/inventory/inventoryChanges.js';
import { givesItem, likelyResponse, openingActivityId, needsAttempt, requiredItemIds, responseGives, responsePrice, responseTakes } from '../../utils/world/activityResponses.js';

const ACTIVITY_MS = 3000;
const OCCUPANCY_REFRESH_MS = 500;
const USER_EYE_FOR_SIGHT = 1.2;
const VENDOR_REACH = 4;

function uniqueActivities(object) {
	const seen = new Map();
	for (const spot of object.spots) {
		for (const activity of spot.activities) if (!seen.has(activity.id)) seen.set(activity.id, activity);
	}
	return [...seen.values()];
}

function availabilityText({ free, total, takenBy }) {
	if (total === 1) {
		if (free === 1) return 'FREE';
		return takenBy[0] === 'YOU' ? 'IN USE · YOU' : `TAKEN · ${takenBy[0].toUpperCase()}`;
	}
	if (free > 0) return `${free} OF ${total} FREE`;
	return takenBy.includes('YOU') ? 'IN USE · YOU' : `ALL ${total} TAKEN`;
}

function holds(inventory, itemId, quantity = 1) {
	const held = (inventory?.items ?? []).find((item) => item.itemId === itemId);
	return !!held && (held.quantity === null || held.quantity >= quantity);
}

/** What the response the player is likely to get asks of them, shaped like a character's request. */
function purchaseOf(object, row, inventory) {
	const { terms, response } = row;
	const credits = responsePrice(response);
	const takes = responseTakes(terms, response);
	return {
		id: `${object.id}:${row.id}`,
		askedBy: object.name,
		credits,
		items: takes,
		gives: responseGives(terms, response),
		reason: row.name,
		affordable: response !== null && (inventory?.credits === null || (inventory?.credits ?? 0) >= credits) && takes.every((entry) => holds(inventory, entry.itemId, entry.quantity)),
	};
}

/** A zone's ancestors, or the zone itself with them, then its floor, joined for a context line. */
export function contextLineFor(layout, zone, { withFloor, includeZone = false }) {
	if (!zone) return '';
	const chain = zoneChain(layout, zone);
	const parts = (includeZone ? chain : chain.slice(0, -1)).map((ancestor) => ancestor.name);
	const floor = withFloor ? layout.floors?.find((candidate) => candidate.id === zone.floorId) : null;
	if (floor) parts.push(floor.name);
	return parts.join(' · ');
}

/**
 * The user's side of the world's activities: object and zone cards, starting
 * and leaving activities, and telling the residents who saw it.
 */
export function usePlayerActivities({ world, worldId, sessionId, location, focusedObject, occupiedSpots: occupiedSpotsRef, playerState: playerStateRef, playerCommands: playerCommandsRef, residentPositions: residentPositionsRef, residentCommands: residentCommandsRef, collisionWorldRef, chatResident, actionSender: actionSenderRef, addToast, onInventory, onLearnedFacts, onNarration, inventory, onTalkToVendor, objectStates, onObjectState }) {
	const layout = world?.layout;
	const withFloor = (layout?.floors?.length ?? 0) > 1;
	const [card, setCard] = useState(null);
	const [highlightedIndex, setHighlightedIndex] = useState(0);
	const [cardChatResidentId, setCardChatResidentId] = useState(chatResident?.id ?? null);
	if ((chatResident?.id ?? null) !== cardChatResidentId) {
		setCardChatResidentId(chatResident?.id ?? null);
		if (chatResident) setCard(null);
	}
	const [activity, setActivity] = useState(null);
	const [hudEntries, setHudEntries] = useState([]);
	const [occupancy, setOccupancy] = useState(() => new Map());
	const gettingUp = useRef(false);
	const [objectStock, setObjectStock] = useState(null);
	const [stockVersion, setStockVersion] = useState(0);
	const [attemptIndex, setAttemptIndex] = useState(null);
	const [pendingPurchase, setPendingPurchase] = useState(null);
	const [previousCardId, setPreviousCardId] = useState(null);
	const cardObjectId = card?.kind === 'object' ? card.id : null;
	const regionId = world?.regionId;
	if (cardObjectId !== previousCardId) {
		setPreviousCardId(cardObjectId);
		setObjectStock(null);
		setAttemptIndex(null);
		setPendingPurchase(null);
	}
	const termsFor = (objectId, activityId) => (world?.activityTerms ?? []).find((terms) => terms.objectId === objectId && terms.activityId === activityId) ?? null;

	const cardZone = card?.kind === 'zone' ? layout?.zones?.find((zone) => zone.id === card.id) ?? null : null;
	const cardObject = card?.kind === 'object' ? layout?.objects?.find((object) => object.id === card.id) ?? null : null;
	if (card?.kind === 'zone' && location?.zone?.id !== card.id) setCard(null);

	const residentNames = useMemo(() => new Map((world?.residents ?? []).map((resident) => [resident.id, resident.assistant.name])), [world]);
	let cardView = null;
	if (cardObject) {
		const objectZone = layout.zones?.find((zone) => zone.id === cardObject.zoneId) ?? null;
		cardView = {
			kind: 'object',
			title: cardObject.name,
			contextLine: contextLineFor(layout, objectZone, { withFloor, includeZone: true }),
			description: cardObject.description,
			rows: [
				...uniqueActivities(cardObject).map((candidate) => {
					const availability = spotAvailability(cardObject, candidate.id, occupancy, residentNames);
					const terms = termsFor(cardObject.id, candidate.id);
					const response = terms ? likelyResponse(terms, { inventory, objectState: objectStates?.[cardObject.id] }) : null;
					const price = responsePrice(response);
					const requiredItemId = terms ? requiredItemIds(terms)[0] : undefined;
					return {
						id: candidate.id,
						kind: 'activity',
						name: candidate.name,
						posture: candidate.posture ?? 'standing',
						availability: availabilityText(availability),
						taken: availability.free === 0 && !availability.takenBy.includes('YOU'),
						terms,
						response,
						price: price > 0 ? `${price} CR` : null,
						requires: requiredItemId !== undefined ? terms.items?.[requiredItemId]?.name ?? null : null,
						needsAttempt: needsAttempt(terms),
					};
				}),
				...(objectStock?.objectId === cardObject.id ? objectStock.takeable : []).map((item) => ({
					id: `take:${item.itemId}`,
					kind: 'take',
					name: `Take ${item.name}`,
					item,
					availability: `×${formatAmount(item.quantity)}`,
				})),
			],
		};
	} else if (cardZone) {
		cardView = {
			kind: 'zone',
			title: cardZone.name,
			contextLine: contextLineFor(layout, cardZone, { withFloor }),
			description: cardZone.description,
			rows: (cardZone.activities ?? []).map((candidate) => ({ id: candidate.id, name: candidate.name, posture: candidate.posture ?? 'standing', availability: null })),
		};
	}

	useEffect(() => {
		if (!cardObjectId || !sessionId) return undefined;
		let active = true;
		const loadStock = async () => {
			try {
				const response = await api.get(`${route('worlds.sessions.objects.show', { world: worldId, session: sessionId, object: cardObjectId })}?regionId=${regionId}`);
				if (!response.ok) throw new Error();
				const stock = await response.json();
				if (active) setObjectStock({ objectId: cardObjectId, takeable: stock.takeable });
			} catch {
				if (active) addToast('Unable to see what is here to take', 'error');
			}
		};
		void loadStock();
		return () => { active = false; };
	}, [cardObjectId, sessionId, worldId, regionId, stockVersion, addToast]);

	const takeItem = useCallback(async (item) => {
		try {
			const response = await api.post(route('worlds.sessions.objects.take', { world: worldId, session: sessionId, object: cardObjectId }), { regionId, itemId: item.itemId });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			onInventory?.(body.inventory);
		} catch (error) {
			addToast(error.message || `Unable to take ${item.name}`, 'error');
		} finally {
			setStockVersion((version) => version + 1);
		}
	}, [worldId, sessionId, cardObjectId, regionId, onInventory, addToast]);

	/** Pays for and checks an activity's terms; resolves to whether the activity may start. */
	const passTerms = useCallback(async (activityItem, attempt) => {
		try {
			const response = await api.post(route('worlds.sessions.activity-uses.store', { world: worldId, session: sessionId }), { regionId, objectId: cardObjectId, activityId: activityItem.id, attempt });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			onInventory?.(body.inventory);
			onLearnedFacts?.(body.learnedFacts);
			if (body.narration) onNarration?.(`${activityItem.name.toUpperCase()}`, { narration: body.narration, succeeded: body.allowed, changes: body.changes });
			if (body.allowed) setStockVersion((version) => version + 1);
			if (body.objectState) onObjectState?.(body.objectState);
			return { allowed: body.allowed, action: body.action ?? null };
		} catch (error) {
			addToast(error.message || `Unable to ${activityItem.name.toLowerCase()}`, 'error');
			return { allowed: false, action: null };
		}
	}, [worldId, sessionId, cardObjectId, regionId, onInventory, onLearnedFacts, onNarration, onObjectState, addToast]);

	useEffect(() => {
		if (!card) return undefined;
		const interval = setInterval(() => setOccupancy(new Map(occupiedSpotsRef.current)), OCCUPANCY_REFRESH_MS);
		return () => clearInterval(interval);
	}, [card, occupiedSpotsRef]);

	const showEntry = useCallback((kind, text) => {
		setHudEntries((entries) => [...entries, { id: crypto.randomUUID(), kind, text }]);
	}, []);
	const expireEntry = useCallback((id) => setHudEntries((entries) => entries.filter((entry) => entry.id !== id)), []);

	/**
	 * `line` and `observation` take who the user is on top of, as each
	 * recipient should read it: her name, or for the one underneath "you" in
	 * the user's action and "me" in her own observation.
	 */
	const deliver = useCallback(({ line, observation, partnerId = null }) => {
		const partnerFor = (residentId, selfWord) => (partnerId === null ? null : partnerId === residentId ? selfWord : residentNames.get(partnerId) ?? 'someone');
		showEntry('line', line(partnerFor(null, 'you')));
		const foot = playerStateRef.current?.footPosition;
		if (!foot) return;
		const collisionWorld = collisionWorldRef.current;
		const floorOf = (y) => floorAt(layout, y)?.id ?? null;
		const onlookers = selectOnlookers({
			residents: world.residents,
			userEye: { x: foot.x, y: foot.y + USER_EYE_FOR_SIGHT, z: foot.z },
			userFloorId: floorOf(foot.y),
			floorOf,
			residentPose: (residentId) => {
				const position = residentPositionsRef.current.get(residentId);
				const yaw = residentCommandsRef.current.get(residentId)?.state()?.rotation?.y;
				return position && typeof yaw === 'number' ? { position, yaw } : null;
			},
			hasLineOfSight: (from, to) => (collisionWorld ? collisionWorld.hasLineOfSight(from, to) : true),
		});
		for (const resident of onlookers) {
			if (resident.id === chatResident?.id) {
				actionSenderRef.current?.(line(partnerFor(resident.id, 'you')));
				continue;
			}
			if (!sessionId) continue;
			const name = resident.assistant.name;
			void (async () => {
				try {
					const response = await api.post(route('worlds.sessions.residents.observations.store', { world: worldId, session: sessionId, resident: resident.id }), { line: observation(partnerFor(resident.id, 'me')) });
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
				} catch (error) {
					console.error(`[usePlayerActivities] could not tell ${name} what the user did`, error);
					addToast(`Could not tell ${name} what you did (${error.message})`, 'error');
				}
			})();
		}
	}, [showEntry, playerStateRef, collisionWorldRef, layout, world, residentPositionsRef, residentCommandsRef, chatResident, actionSenderRef, sessionId, worldId, addToast, residentNames]);

	const residentUnderUser = useCallback((spotId) => holderUnder(occupiedSpotsRef.current, spotId, 'user'), [occupiedSpotsRef]);

	const releaseSpot = useCallback((spotId) => {
		if (spotId) releaseHeldSpot(occupiedSpotsRef.current, spotId, 'user');
	}, [occupiedSpotsRef]);

	const vendorNearby = useCallback((terms) => {
		if (!terms?.vendorResidentId) return null;
		const vendor = world?.residents?.find((resident) => resident.id === terms.vendorResidentId) ?? null;
		const vendorPosition = vendor ? residentPositionsRef.current.get(vendor.id) : null;
		const foot = playerStateRef.current?.footPosition;
		if (!vendorPosition || !foot) return null;
		return Math.hypot(vendorPosition.x - foot.x, vendorPosition.z - foot.z) <= VENDOR_REACH ? vendor : null;
	}, [world, residentPositionsRef, playerStateRef]);

	const start = useCallback(async (index, attempt, confirmed = false) => {
		if (!cardView || !cardView.rows[index]) return;
		if (cardView.rows[index].kind === 'take') {
			await takeItem(cardView.rows[index].item);
			return;
		}
		if (activity) {
			showEntry('notice', activity.kind === 'resting' ? 'SPACE — GET UP FIRST' : 'FINISH WHAT YOU ARE DOING FIRST');
			return;
		}
		const commands = playerCommandsRef.current;
		if (!commands) return;
		const row = cardView.rows[index];

		if (cardView.kind === 'zone') {
			const zoneActivity = cardZone.activities.find((candidate) => candidate.id === row.id);
			setCard(null);
			commands.setActivity({ activityId: zoneActivity.id });
			setActivity({ key: crypto.randomUUID(), kind: 'zone', activity: zoneActivity, object: null, spot: null, cancelled: false });
			return;
		}

		const chosen = uniqueActivities(cardObject).find((candidate) => candidate.id === row.id);
		const foot = playerStateRef.current?.footPosition ?? cardObject.position;
		const spot = nearestFreeSpot(cardObject, chosen.id, occupiedSpotsRef.current, foot);
		if (!spot) {
			const availability = spotAvailability(cardObject, chosen.id, occupiedSpotsRef.current, residentNames);
			showEntry('notice', availability.total > 1 ? `NOTHING FREE — ALL ${availability.total} ARE TAKEN` : `TAKEN BY ${availability.takenBy[0]?.toUpperCase() ?? 'SOMEONE'}`);
			return;
		}
		let narratedAction = null;
		if (row.terms && sessionId) {
			const vendor = vendorNearby(row.terms);
			if (vendor) {
				setCard(null);
				onTalkToVendor?.(vendor, actionLine({ activity: chosen, object: cardObject }));
				return;
			}
			const missingItemId = requiredItemIds(row.terms).find((itemId) => !holds(inventory, itemId));
			const supplierIndex = missingItemId !== undefined
				? cardView.rows.findIndex((candidate) => candidate.kind === 'activity' && candidate.terms && givesItem(candidate.terms, missingItemId))
				: -1;
			if (supplierIndex >= 0) {
				const supplierRow = cardView.rows[supplierIndex];
				const supplierActivity = uniqueActivities(cardObject).find((candidate) => candidate.id === supplierRow.id);
				const supplierVendor = vendorNearby(supplierRow.terms);
				if (supplierVendor) {
					setCard(null);
					onTalkToVendor?.(supplierVendor, actionLine({ activity: supplierActivity, object: cardObject }));
					return;
				}
				if (!confirmed) {
					setPendingPurchase({ index: supplierIndex, attempt: null, then: index });
					return;
				}
				setPendingPurchase(null);
				if (!(await passTerms(supplierActivity, null)).allowed) return;
			}
			if (row.needsAttempt && attempt === undefined) {
				setAttemptIndex(index);
				return;
			}
			setAttemptIndex(null);
			if (responsePrice(row.response) > 0 && !confirmed) {
				setPendingPurchase({ index, attempt: attempt ?? null });
				return;
			}
			setPendingPurchase(null);
			const outcome = await passTerms(chosen, attempt ?? null);
			if (!outcome.allowed) return;
			narratedAction = outcome.action;
		}
		const spokenLine = narratedAction ? () => `*${narratedAction}*` : null;
		const observedLine = narratedAction ? () => `*The user ${narratedAction}*` : null;
		setCard(null);
		claimSpot(occupiedSpotsRef.current, spot, 'user');
		commands.setActivity({ spotId: spot.id, activityId: chosen.id });

		if (activityKind(chosen, false) === 'resting') {
			setActivity({ key: crypto.randomUUID(), kind: 'resting', activity: chosen, object: cardObject, spot, settling: true });
			await commands.settleOnSpot({ spot, posture: chosen.posture, getTier: () => stackTier(occupiedSpotsRef.current, spot.id, 'user') });
			setActivity((current) => (current?.spot?.id === spot.id ? { ...current, settling: false } : current));
			deliver({
				line: spokenLine ?? ((onTopOf) => actionLine({ activity: chosen, object: cardObject, onTopOf })),
				observation: observedLine ?? ((onTopOf) => observationLine({ activity: chosen, object: cardObject, onTopOf })),
				partnerId: residentUnderUser(spot.id),
			});
			return;
		}

		setActivity({ key: crypto.randomUUID(), kind: 'standing', activity: chosen, object: cardObject, spot, cancelled: false, spokenLine, observedLine });
		void commands.faceToward(cardObject.position);
	}, [cardView, activity, playerCommandsRef, cardZone, cardObject, playerStateRef, occupiedSpotsRef, residentNames, showEntry, deliver, residentUnderUser, takeItem, passTerms, sessionId, vendorNearby, onTalkToVendor, inventory]);

	const getUp = useCallback(async () => {
		if (activity?.kind !== 'resting' || activity.settling || gettingUp.current) return;
		gettingUp.current = true;
		try {
			const partnerId = residentUnderUser(activity.spot.id);
			await playerCommandsRef.current?.getUp();
			releaseSpot(activity.spot.id);
			playerCommandsRef.current?.setActivity({});
			setActivity(null);
			deliver({
				line: (offOf) => getUpLine(activity.object, offOf),
				observation: (offOf) => observationGetUpLine(activity.object, offOf),
				partnerId,
			});
		} finally {
			gettingUp.current = false;
		}
	}, [activity, playerCommandsRef, releaseSpot, residentUnderUser, deliver]);

	const cancel = useCallback(() => {
		if (!activity || activity.kind === 'resting' || activity.cancelled) return;
		releaseSpot(activity.spot?.id);
		playerCommandsRef.current?.setActivity({});
		setActivity({ ...activity, cancelled: true });
	}, [activity, releaseSpot, playerCommandsRef]);

	const complete = useCallback(() => {
		if (!activity || activity.cancelled) return;
		releaseSpot(activity.spot?.id);
		playerCommandsRef.current?.setActivity({});
		deliver({
			line: activity.spokenLine ?? (() => actionLine({ activity: activity.activity, object: activity.object })),
			observation: activity.observedLine ?? (() => observationLine({ activity: activity.activity, object: activity.object })),
		});
	}, [activity, releaseSpot, playerCommandsRef, deliver]);

	const finish = useCallback(() => setActivity(null), []);

	const openObjectCard = useCallback((objectId) => {
		setOccupancy(new Map(occupiedSpotsRef.current));
		setCard({ kind: 'object', id: objectId });
		setHighlightedIndex(0);
	}, [occupiedSpotsRef]);
	const closeCard = useCallback(() => setCard(null), []);

	const bumpChoice = useRef(null);
	/** Walking into a blocking object chooses its opening activity, as if the player had opened its card and picked it. */
	const bumpInto = useCallback((objectId) => {
		const activityId = openingActivityId(world?.activityTerms, objectId);
		if (!activityId) return;
		bumpChoice.current = { objectId, activityId };
		openObjectCard(objectId);
	}, [world, openObjectCard]);

	useEffect(() => {
		const choice = bumpChoice.current;
		if (!choice || choice.objectId !== cardObjectId || !cardView) return;
		bumpChoice.current = null;
		const index = cardView.rows.findIndex((row) => row.kind === 'activity' && row.id === choice.activityId);
		if (index >= 0) void start(index);
	}, [cardObjectId, cardView, start]);

	useEffect(() => {
		const rowCount = cardView?.rows.length ?? 0;
		const keyDown = (event) => {
			if (isTypingTarget(event.target) || pendingPurchase) return;
			switch (event.code) {
				case 'KeyE':
					if (card?.kind === 'object') setCard(null);
					else if (focusedObject) openObjectCard(focusedObject.id);
					return;
				case 'KeyG':
					if (card?.kind === 'zone') setCard(null);
					else if (location?.zone) {
						setCard({ kind: 'zone', id: location.zone.id });
						setHighlightedIndex(0);
					}
					return;
				case 'Escape':
					if (card) setCard(null);
					return;
				case 'ArrowDown':
				case 'ArrowUp':
					if (!card) return;
					event.preventDefault();
					if (rowCount > 0) setHighlightedIndex((index) => (index + (event.code === 'ArrowDown' ? 1 : -1) + rowCount) % rowCount);
					return;
				case 'Enter':
				case 'NumpadEnter':
					if (!card) return;
					event.preventDefault();
					if (rowCount > 0) void start(highlightedIndex);
					return;
				default:
			}
		};
		window.addEventListener('keydown', keyDown, true);
		return () => window.removeEventListener('keydown', keyDown, true);
	}, [card, cardView?.rows.length, focusedObject, location, highlightedIndex, start, openObjectCard, pendingPurchase]);

	const releaseAll = useCallback(() => {
		releaseAllSpots(occupiedSpotsRef.current, 'user');
	}, [occupiedSpotsRef]);

	useEffect(() => releaseAll, [releaseAll]);

	return {
		cardView,
		cardKey: card ? `${card.kind}:${card.id}` : null,
		cardObjectId: card?.kind === 'object' ? card.id : null,
		highlightedIndex,
		setHighlightedIndex,
		chooseRow: start,
		attemptRow: attemptIndex !== null ? cardView?.rows[attemptIndex] ?? null : null,
		purchase: pendingPurchase && cardObject && cardView?.rows[pendingPurchase.index]?.terms ? purchaseOf(cardObject, cardView.rows[pendingPurchase.index], inventory) : null,
		confirmPurchase: () => {
			if (!pendingPurchase) return;
			if (pendingPurchase.then !== undefined) void start(pendingPurchase.then, undefined, true);
			else void start(pendingPurchase.index, pendingPurchase.attempt, true);
		},
		cancelPurchase: () => setPendingPurchase(null),
		submitAttempt: (text) => { if (attemptIndex !== null) void start(attemptIndex, text); },
		cancelAttempt: () => setAttemptIndex(null),
		closeCard,
		bumpInto,
		activity,
		getUp,
		cancel,
		complete,
		finish,
		hudEntries,
		expireEntry,
		releaseAll,
		activityMs: ACTIVITY_MS,
	};
}
