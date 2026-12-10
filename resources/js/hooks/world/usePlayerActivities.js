import { useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { activityRows, objectCard, purchaseOf, zoneCard } from '../../components/world/activities/activityCard.js';
import { activityKind, nearestFreeSpot, stepBeforeActivity } from '../../components/world/activities/playerActivities.js';
import { actionLine, getUpLine, observationGetUpLine, observationLine } from '../../components/world/residents/activityLines.js';
import { spotAvailability } from '../../components/world/navigation/objectFocus.js';
import { claimSpot, holderUnder, releaseAllSpots, releaseSpot, stackTier } from '../../components/world/navigation/spotOccupancy.js';
import { KEY_PRIORITY } from '../../components/world/navigation/worldKeys.js';
import { openingActivityId } from '../../utils/world/activityResponses.js';
import useOnlookers from './useOnlookers.js';
import { useKeyShortcuts } from './useWorldKeys.js';

const ACTIVITY_MS = 3000;
const OCCUPANCY_REFRESH_MS = 500;
const VENDOR_REACH = 4;
const NOTHING = [];

const cardOf = (kind, id) => ({ kind, id, highlightedIndex: 0, attemptId: null, purchase: null });

/** How the user and the residents around them read an activity; `action` is the narrator's own words for it, when there are any. */
function linesFor(activity, object, action = null) {
	if (action) return { line: () => `*${action}*`, observation: () => `*The user ${action}*` };
	return {
		line: (onTopOf) => actionLine({ activity, object, onTopOf }),
		observation: (onTopOf) => observationLine({ activity, object, onTopOf }),
	};
}

/**
 * The user's side of the world's activities: the card of the object in front
 * of them or the zone they are in, what an activity asks of them before it
 * starts, and the activity they are doing.
 */
export function usePlayerActivities({ world, worldId, sessionId, location, focusedObject, objectStates, residentNames, inventory, live, chat, onInventory, onLearnedFacts, onNarration, onObjectState, addToast }) {
	const { playerState, playerCommands, residentPositions, occupiedSpots } = live;
	const layout = world?.layout;
	const [card, setCard] = useState(null);
	const [activity, setActivity] = useState(null);
	const [hudEntries, setHudEntries] = useState([]);
	const [occupancy, setOccupancy] = useState(() => new Map());
	const [stock, setStock] = useState(null);
	const [stockVersion, setStockVersion] = useState(0);
	const isGettingUp = useRef(false);

	const chatResidentId = chat.resident?.id ?? null;
	const [seenChatResidentId, setSeenChatResidentId] = useState(chatResidentId);
	if (chatResidentId !== seenChatResidentId) {
		setSeenChatResidentId(chatResidentId);
		if (chatResidentId !== null) setCard(null);
	}
	const cardObject = card?.kind === 'object' ? layout?.objects?.find((object) => object.id === card.id) ?? null : null;
	const cardZone = card?.kind === 'zone' && location?.zone?.id === card.id ? location.zone : null;
	if (card && !cardObject && !cardZone) setCard(null);

	const tellOnlookers = useOnlookers({ world, worldId, sessionId, live, chat, residentNames, addToast });

	const detailsOf = (object, heldInventory) => ({ activityTerms: world.activityTerms ?? NOTHING, inventory: heldInventory, objectState: objectStates[object.id], occupancy, residentNames });
	const buildCard = () => {
		if (cardObject) return objectCard(cardObject, { layout, takeable: stock?.objectId === cardObject.id ? stock.takeable : NOTHING, ...detailsOf(cardObject, inventory) });
		return cardZone && zoneCard(cardZone, layout);
	};
	const cardView = buildCard();
	const rowOf = (rowId) => cardView?.rows.find((row) => row.id === rowId) ?? null;
	const purchasedRow = rowOf(card?.purchase?.id);

	const closeCard = () => setCard(null);
	const changeCard = (change) => setCard((current) => current && { ...current, ...change });
	const openObjectCard = (objectId) => {
		setOccupancy(new Map(occupiedSpots.current));
		setCard(cardOf('object', objectId));
	};

	const cardObjectId = cardObject?.id ?? null;
	const regionId = world?.regionId;
	useEffect(() => {
		if (!cardObjectId || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const { takeable } = await readJson(await api.get(`${route('worlds.sessions.objects.show', { world: worldId, session: sessionId, object: cardObjectId })}?regionId=${regionId}`));
				if (!cancelled) setStock({ objectId: cardObjectId, takeable });
			} catch {
				if (!cancelled) addToast('Unable to see what is here to take', 'error');
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [cardObjectId, sessionId, worldId, regionId, stockVersion, addToast]);

	const isCardOpen = card !== null;
	useEffect(() => {
		if (!isCardOpen) return undefined;
		const interval = setInterval(() => setOccupancy(new Map(occupiedSpots.current)), OCCUPANCY_REFRESH_MS);
		return () => clearInterval(interval);
	}, [isCardOpen, occupiedSpots]);

	useEffect(() => {
		const spots = occupiedSpots.current;
		return () => releaseAllSpots(spots, 'user');
	}, [occupiedSpots]);

	const showEntry = (kind, text) => setHudEntries((entries) => [...entries, { id: crypto.randomUUID(), kind, text }]);
	const deliver = (lines, partnerId = null) => {
		showEntry('line', lines.line(residentNames.get(partnerId) ?? null));
		tellOnlookers(lines, partnerId);
	};

	const takeItem = async (item) => {
		try {
			onInventory((await readJson(await api.post(route('worlds.sessions.objects.take', { world: worldId, session: sessionId, object: cardObjectId }), { regionId, itemId: item.itemId }))).inventory);
		} catch (error) {
			addToast(error.message || `Unable to take ${item.name}`, 'error');
		} finally {
			setStockVersion((version) => version + 1);
		}
	};

	/** Has the server check and settle an activity's terms; resolves to its answer, or to null after showing why it failed. */
	const settleTerms = async (object, { activity: wanted }, attempt = null) => {
		try {
			const answer = await readJson(await api.post(route('worlds.sessions.activity-uses.store', { world: worldId, session: sessionId }), { regionId, objectId: object.id, activityId: wanted.id, attempt }));
			onInventory(answer.inventory);
			onLearnedFacts(answer.learnedFacts);
			if (answer.narration) onNarration(wanted.name.toUpperCase(), { narration: answer.narration, succeeded: answer.allowed, changes: answer.changes });
			if (answer.allowed) setStockVersion((version) => version + 1);
			if (answer.objectState) onObjectState(answer.objectState);
			return answer;
		} catch (error) {
			addToast(error.message || `Unable to ${wanted.name.toLowerCase()}`, 'error');
			return null;
		}
	};

	const findVendor = (terms) => {
		const vendor = world.residents.find((resident) => resident.id === terms.vendorResidentId);
		const position = vendor && residentPositions.current.get(vendor.id);
		const foot = playerState.current?.footPosition;
		return position && foot && Math.hypot(position.x - foot.x, position.z - foot.z) <= VENDOR_REACH ? vendor : null;
	};

	const perform = async (chosen, object, spot, lines) => {
		const commands = playerCommands.current;
		if (!commands) return;
		const kind = activityKind(chosen, object === null);
		const started = { key: crypto.randomUUID(), kind, activity: chosen, object, spot, lines, cancelled: false, settling: kind === 'resting' };
		closeCard();
		if (spot) claimSpot(occupiedSpots.current, spot, 'user');
		commands.setActivity({ spotId: spot?.id, activityId: chosen.id });
		setActivity(started);
		if (kind === 'standing') void commands.faceToward(object.position);
		if (kind !== 'resting') return;
		await commands.settleOnSpot({ spot, posture: chosen.posture, getTier: () => stackTier(occupiedSpots.current, spot.id, 'user') });
		setActivity((current) => (current?.key === started.key ? { ...current, settling: false } : current));
		deliver(lines, holderUnder(occupiedSpots.current, spot.id, 'user'));
	};

	/** Starts an activity of an object, or the step it needs first. `heldInventory` is what the player holds now. */
	const begin = async (object, activityId, { attempt, isConfirmed = false, heldInventory = inventory } = {}) => {
		const rows = activityRows(object, detailsOf(object, heldInventory));
		const row = rows.find((candidate) => candidate.id === activityId);
		const spot = nearestFreeSpot(object, activityId, occupiedSpots.current, playerState.current?.footPosition ?? object.position);
		if (!spot) {
			const { total, takenBy } = spotAvailability(object, activityId, occupiedSpots.current, residentNames);
			showEntry('notice', total > 1 ? `NOTHING FREE — ALL ${total} ARE TAKEN` : `TAKEN BY ${takenBy[0]?.toUpperCase() ?? 'SOMEONE'}`);
			return;
		}
		if (!row.terms || !sessionId) {
			await perform(row.activity, object, spot, linesFor(row.activity, object));
			return;
		}

		const step = stepBeforeActivity({ rows, row, inventory: heldInventory, findVendor, attempt, isConfirmed });
		if (step.kind === 'talk') {
			closeCard();
			chat.openWithLine(step.vendor, actionLine({ activity: step.row.activity, object }));
		} else if (step.kind === 'buy') {
			changeCard({ purchase: { id: step.row.id, thenId: activityId } });
		} else if (step.kind === 'attempt') {
			changeCard({ attemptId: activityId });
		} else if (step.kind === 'confirm') {
			changeCard({ attemptId: null, purchase: { id: activityId, attempt } });
		} else {
			changeCard({ attemptId: null });
			const answer = await settleTerms(object, row, attempt);
			if (answer?.allowed) await perform(row.activity, object, spot, linesFor(row.activity, object, answer.action));
		}
	};

	const isBusy = () => {
		if (activity) showEntry('notice', activity.kind === 'resting' ? 'SPACE — GET UP FIRST' : 'FINISH WHAT YOU ARE DOING FIRST');
		return activity !== null;
	};
	const chooseRow = async (index) => {
		const row = cardView?.rows[index];
		if (!row) return;
		if (row.kind === 'take') await takeItem(row.item);
		else if (isBusy()) return;
		else if (cardObject) await begin(cardObject, row.id);
		else await perform(row.activity, null, null, linesFor(row.activity, null));
	};
	/** Walking into a blocking object opens its card and starts the activity that clears the way. */
	const bumpInto = (objectId) => {
		const activityId = openingActivityId(world.activityTerms, objectId);
		if (card || !activityId) return;
		openObjectCard(objectId);
		if (!isBusy()) void begin(layout.objects.find((object) => object.id === objectId), activityId);
	};

	/** Pays for what the player agreed to; something bought for another activity goes on to that one, with the inventory as it is after buying. */
	const confirmPurchase = async () => {
		const { id, attempt, thenId } = card.purchase;
		changeCard({ purchase: null });
		if (!thenId) {
			await begin(cardObject, id, { attempt, isConfirmed: true });
			return;
		}
		const answer = await settleTerms(cardObject, purchasedRow);
		if (answer?.allowed) await begin(cardObject, thenId, { heldInventory: answer.inventory ?? inventory });
	};

	const leaveSpot = () => {
		if (activity.spot) releaseSpot(occupiedSpots.current, activity.spot.id, 'user');
		playerCommands.current?.setActivity({});
	};
	const getUp = async () => {
		if (activity?.kind !== 'resting' || activity.settling || isGettingUp.current) return;
		isGettingUp.current = true;
		try {
			const partnerId = holderUnder(occupiedSpots.current, activity.spot.id, 'user');
			await playerCommands.current?.getUp();
			leaveSpot();
			setActivity(null);
			deliver({ line: (offOf) => getUpLine(activity.object, offOf), observation: (offOf) => observationGetUpLine(activity.object, offOf) }, partnerId);
		} finally {
			isGettingUp.current = false;
		}
	};
	const cancel = () => {
		if (!activity || activity.kind === 'resting' || activity.cancelled) return;
		leaveSpot();
		setActivity({ ...activity, cancelled: true });
	};
	const complete = () => {
		if (!activity || activity.cancelled) return;
		leaveSpot();
		deliver(activity.lines);
	};

	const highlight = (highlightedIndex) => changeCard({ highlightedIndex });
	const moveHighlight = (step) => {
		const { length } = cardView.rows;
		if (length > 0) highlight((card.highlightedIndex + step + length) % length);
	};
	const toggleCard = (kind, open) => (card?.kind === kind ? closeCard : open);
	useKeyShortcuts({
		inspect: toggleCard('object', focusedObject && (() => openObjectCard(focusedObject.id))),
		aboutPlace: toggleCard('zone', location?.zone && (() => setCard(cardOf('zone', location.zone.id)))),
		close: card && closeCard,
		up: card && (() => moveHighlight(-1)),
		down: card && (() => moveHighlight(1)),
		confirm: card && (() => void chooseRow(card.highlightedIndex)),
	}, { priority: KEY_PRIORITY.card });

	return {
		cardView,
		cardKey: card && `${card.kind}:${card.id}`,
		cardObjectId,
		highlightedIndex: card?.highlightedIndex ?? 0,
		highlight,
		chooseRow,
		closeCard,
		bumpInto,
		attemptRow: rowOf(card?.attemptId),
		submitAttempt: (text) => begin(cardObject, card.attemptId, { attempt: text }),
		cancelAttempt: () => changeCard({ attemptId: null }),
		purchase: purchasedRow && purchaseOf(cardObject, purchasedRow, inventory),
		confirmPurchase,
		cancelPurchase: () => changeCard({ purchase: null }),
		activity,
		activityMs: ACTIVITY_MS,
		getUp,
		cancel,
		complete,
		finish: () => setActivity(null),
		hudEntries,
		expireEntry: (id) => setHudEntries((entries) => entries.filter((entry) => entry.id !== id)),
	};
}
