import { useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { Activity, CurrentWorld, ExchangedItem, Inventory, InventoryChanges, KnownFact, Narration, ObjectState, OccupiedSpots, SessionObjectState, Spot, WorldObject, Zone, ActivityTerms, Floor } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ActivityLines } from './useOnlookers.ts';
import type { ResidentChat } from './useResidentChat.ts';
import { activityRows, objectCard, purchaseOf, zoneCard } from '../../components/world/activities/activityCard.ts';
import type { ObjectActivityRow, ObjectCard, Purchase, ZoneCard } from '../../components/world/activities/activityCard.ts';
import type { ActivityKind } from '../../components/world/activities/playerActivities.ts';
import { activityKind, nearestFreeSpot, stepBeforeActivity } from '../../components/world/activities/playerActivities.ts';
import { actionLine, getUpLine, observationGetUpLine, observationLine } from '../../components/world/residents/activityLines.ts';
import { spotAvailability } from '../../components/world/navigation/objectFocus.ts';
import { claimSpot, holderUnder, releaseAllSpots, releaseSpot, stackTier } from '../../components/world/navigation/spotOccupancy.ts';
import { KEY_PRIORITY } from '../../components/world/navigation/worldKeys.ts';
import { openingActivityId } from '../../utils/world/activityResponses.ts';
import useOnlookers from './useOnlookers.ts';
import { useKeyShortcuts } from './useWorldKeys.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

const ACTIVITY_MS = 3000;
const OCCUPANCY_REFRESH_MS = 500;
const VENDOR_REACH = 4;
const NOTHING: never[] = [];

/** Where the player is. `announce` says whether coming here deserves a title card. */
export interface PlayerLocation {
	floor: Floor | null;
	zone: Zone | null;
	zoneChain: Zone[];
	announce: boolean;
}

/** The open card. A purchase with a `thenId` is for something that activity needs. */
interface OpenCard {
	kind: 'object' | 'zone';
	id: string;
	highlightedIndex: number;
	attemptId: string | null;
	purchase: { id: string; attempt?: string | null; thenId?: string } | null;
}

/** What the player is doing. One in a zone has no object or spot. */
export interface PlayerActivity {
	key: string;
	kind: ActivityKind;
	activity: Activity;
	object: WorldObject | null;
	spot: Spot | null;
	lines: ActivityLines;
	cancelled: boolean;
	settling: boolean;
}

export interface HudEntry {
	id: string;
	kind: 'line' | 'notice';
	text: string;
}

/** What the server answers when the player uses an activity with terms. */
export interface ActivityOutcome {
	allowed: boolean;
	narration: string | null;
	action: string | null;
	inventory: Inventory | null;
	changes: InventoryChanges | null;
	learnedFacts: KnownFact[];
	objectState: SessionObjectState | null;
}

interface BeginOptions {
	attempt?: string | null;
	isConfirmed?: boolean;
	heldInventory?: Inventory | null;
}

interface PlayerActivitiesOptions {
	world: CurrentWorld | null;
	worldId: number | string;
	sessionId: number | string | null;
	location: PlayerLocation | null;
	focusedObject: WorldObject | null;
	objectStates: Record<string, ObjectState>;
	residentNames: Map<number, string>;
	inventory: Inventory | null;
	live: LiveWorld;
	chat: ResidentChat;
	onInventory: (inventory: Inventory | null) => void;
	onLearnedFacts: (learnedFacts: KnownFact[]) => void;
	onNarration: (title: string, body: Narration) => void;
	onObjectState: (objectState: SessionObjectState) => void;
}

export interface PlayerActivities {
	cardView: ObjectCard | ZoneCard | null;
	cardKey: string | null;
	cardObjectId: string | null;
	highlightedIndex: number;
	highlight: (index: number) => void;
	chooseRow: (index: number) => Promise<void>;
	closeCard: () => void;
	/** Walking into a blocking object opens its card and starts the activity that clears the way. */
	bumpInto: (objectId: string) => void;
	attemptRow: ObjectActivityRow | null;
	submitAttempt: (text: string | null) => Promise<void>;
	cancelAttempt: () => void;
	purchase: Purchase | null;
	/** Pays for what the player agreed to; something bought for another activity goes on to that one, with the inventory as it is after buying. */
	confirmPurchase: () => Promise<void>;
	cancelPurchase: () => void;
	activity: PlayerActivity | null;
	activityMs: number;
	getUp: () => Promise<void>;
	cancel: () => void;
	complete: () => void;
	finish: () => void;
	hudEntries: HudEntry[];
	expireEntry: (id: string) => void;
}

const cardOf = (kind: OpenCard['kind'], id: string): OpenCard => ({ kind, id, highlightedIndex: 0, attemptId: null, purchase: null });

/** How the user and the residents around them read an activity; `action` is the narrator's own words for it, when there are any. */
function linesFor(activity: Activity, object: WorldObject | null, action: string | null = null): ActivityLines {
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
export function usePlayerActivities({ world, worldId, sessionId, location, focusedObject, objectStates, residentNames, inventory, live, chat, onInventory, onLearnedFacts, onNarration, onObjectState }: PlayerActivitiesOptions): PlayerActivities {
	const dispatch = useAppDispatch();
	const { playerState, playerCommands, residentPositions, occupiedSpots } = live;
	const layout = world?.layout;
	const [card, setCard] = useState<OpenCard | null>(null);
	const [activity, setActivity] = useState<PlayerActivity | null>(null);
	const [hudEntries, setHudEntries] = useState<HudEntry[]>([]);
	const [occupancy, setOccupancy] = useState<OccupiedSpots>(() => new Map());
	const [stock, setStock] = useState<{ objectId: string; takeable: ExchangedItem[] } | null>(null);
	const [stockVersion, setStockVersion] = useState(0);
	const isGettingUp = useRef(false);

	const chatResidentId = chat.resident?.id ?? null;
	const [seenChatResidentId, setSeenChatResidentId] = useState(chatResidentId);
	if (chatResidentId !== seenChatResidentId) {
		setSeenChatResidentId(chatResidentId);
		if (chatResidentId !== null) setCard(null);
	}
	const cardObject = card?.kind === 'object' ? layout?.objects.find((object) => object.id === card.id) ?? null : null;
	const cardZone = card?.kind === 'zone' && location?.zone?.id === card.id ? location.zone : null;
	if (card && !cardObject && !cardZone) setCard(null);

	const tellOnlookers = useOnlookers({ world, worldId, sessionId, live, chat, residentNames });

	const detailsOf = (object: WorldObject, heldInventory: Inventory | null) => ({ activityTerms: world?.activityTerms ?? NOTHING, inventory: heldInventory, objectState: objectStates[object.id], occupancy, residentNames });
	const buildCard = () => {
		if (!layout) return null;
		if (cardObject) return objectCard(cardObject, { layout, takeable: stock?.objectId === cardObject.id ? stock.takeable : NOTHING, ...detailsOf(cardObject, inventory) });
		return cardZone && zoneCard(cardZone, layout);
	};
	const cardView = buildCard();
	const activityRowOf = (rowId: string | null | undefined) => (cardView?.kind === 'object' ? cardView.rows.find((row) => row.kind === 'activity' && row.id === rowId) as ObjectActivityRow | undefined ?? null : null);
	const purchasedRow = activityRowOf(card?.purchase?.id);

	const closeCard = () => setCard(null);
	const changeCard = (change: Partial<OpenCard>) => setCard((current) => current && { ...current, ...change });
	const openObjectCard = (objectId: string) => {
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
				const { takeable } = await readJson<{ takeable: ExchangedItem[] }>(await api.get(`${route('worlds.sessions.objects.show', { world: worldId, session: sessionId, object: cardObjectId })}?regionId=${regionId}`));
				if (!cancelled) setStock({ objectId: cardObjectId, takeable });
			} catch {
				if (!cancelled) dispatch(toastShown('Unable to see what is here to take', 'error'));
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [cardObjectId, sessionId, worldId, regionId, stockVersion, dispatch]);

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

	const showEntry = (kind: HudEntry['kind'], text: string) => setHudEntries((entries) => [...entries, { id: crypto.randomUUID(), kind, text }]);
	/** The resident the user lies on top of in a shared spot. */
	const residentUnder = (spotId: string) => {
		const holder = holderUnder(occupiedSpots.current, spotId, 'user');
		return holder === 'user' ? null : holder;
	};
	const deliver = (lines: ActivityLines, partnerId: number | null = null) => {
		showEntry('line', lines.line(partnerId === null ? null : residentNames.get(partnerId)));
		tellOnlookers(lines, partnerId);
	};

	const takeItem = async (item: ExchangedItem) => {
		if (!sessionId || !cardObjectId) return;
		try {
			onInventory((await readJson<{ inventory: Inventory }>(await api.post(route('worlds.sessions.objects.take', { world: worldId, session: sessionId, object: cardObjectId }), { regionId, itemId: item.itemId }))).inventory);
		} catch (error) {
			dispatch(toastShown(failureReason(error, `Unable to take ${item.name}`), 'error'));
		} finally {
			setStockVersion((version) => version + 1);
		}
	};

	/** Has the server check and settle an activity's terms; resolves to its answer, or to null after showing why it failed. */
	const settleTerms = async (object: WorldObject, { activity: wanted }: ObjectActivityRow, attempt: string | null = null) => {
		if (!sessionId) return null;
		try {
			const answer = await readJson<ActivityOutcome>(await api.post(route('worlds.sessions.activity-uses.store', { world: worldId, session: sessionId }), { regionId, objectId: object.id, activityId: wanted.id, attempt }));
			onInventory(answer.inventory);
			onLearnedFacts(answer.learnedFacts);
			if (answer.narration) onNarration(wanted.name.toUpperCase(), { narration: answer.narration, succeeded: answer.allowed, changes: answer.changes });
			if (answer.allowed) setStockVersion((version) => version + 1);
			if (answer.objectState) onObjectState(answer.objectState);
			return answer;
		} catch (error) {
			dispatch(toastShown(failureReason(error, `Unable to ${wanted.name.toLowerCase()}`), 'error'));
			return null;
		}
	};

	const findVendor = (terms: ActivityTerms | null) => {
		const vendor = world?.residents.find((resident) => resident.id === terms?.vendorResidentId);
		const position = vendor && residentPositions.current.get(vendor.id);
		const foot = playerState.current?.footPosition;
		return position && foot && Math.hypot(position.x - foot.x, position.z - foot.z) <= VENDOR_REACH ? vendor : null;
	};

	const perform = async (chosen: Activity, object: WorldObject | null, spot: Spot | null, lines: ActivityLines) => {
		const commands = playerCommands.current;
		if (!commands) return;
		const kind = activityKind(chosen, object === null);
		const started: PlayerActivity = { key: crypto.randomUUID(), kind, activity: chosen, object, spot, lines, cancelled: false, settling: kind === 'resting' };
		closeCard();
		if (spot) claimSpot(occupiedSpots.current, spot, 'user');
		commands.setActivity({ spotId: spot?.id, activityId: chosen.id });
		setActivity(started);
		if (kind === 'standing' && object) void commands.faceToward(object.position);
		if (kind !== 'resting' || !spot || !chosen.posture) return;
		await commands.settleOnSpot({ spot, posture: chosen.posture, getTier: () => stackTier(occupiedSpots.current, spot.id, 'user') });
		setActivity((current) => (current?.key === started.key ? { ...current, settling: false } : current));
		deliver(lines, residentUnder(spot.id));
	};

	/** Starts an activity of an object, or the step it needs first. `heldInventory` is what the player holds now. */
	const begin = async (object: WorldObject, activityId: string, { attempt, isConfirmed = false, heldInventory = inventory }: BeginOptions = {}) => {
		const rows = activityRows(object, detailsOf(object, heldInventory));
		const row = rows.find((candidate) => candidate.id === activityId);
		const spot = nearestFreeSpot(object, activityId, occupiedSpots.current, playerState.current?.footPosition ?? object.position);
		if (!spot) {
			const { total, takenBy } = spotAvailability(object, activityId, occupiedSpots.current, residentNames);
			showEntry('notice', total > 1 ? `NOTHING FREE — ALL ${total} ARE TAKEN` : `TAKEN BY ${takenBy[0]?.toUpperCase() ?? 'SOMEONE'}`);
			return;
		}
		if (!row) return;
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
	const chooseRow = async (index: number) => {
		const row = cardView?.rows[index];
		if (!row) return;
		if (row.kind === 'take') await takeItem(row.item);
		else if (isBusy()) return;
		else if (cardObject) await begin(cardObject, row.id);
		else await perform(row.activity, null, null, linesFor(row.activity, null));
	};
	const bumpInto = (objectId: string) => {
		const activityId = openingActivityId(world?.activityTerms, objectId);
		if (card || !activityId) return;
		openObjectCard(objectId);
		const object = layout?.objects.find((candidate) => candidate.id === objectId);
		if (!isBusy() && object) void begin(object, activityId);
	};

	const confirmPurchase = async () => {
		if (!card?.purchase || !cardObject || !purchasedRow) return;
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
		if (activity?.spot) releaseSpot(occupiedSpots.current, activity.spot.id, 'user');
		playerCommands.current?.setActivity({});
	};
	const getUp = async () => {
		if (activity?.kind !== 'resting' || activity.settling || isGettingUp.current) return;
		const { object, spot } = activity;
		if (!object || !spot) return;
		isGettingUp.current = true;
		try {
			const partnerId = residentUnder(spot.id);
			await playerCommands.current?.getUp();
			leaveSpot();
			setActivity(null);
			deliver({ line: (offOf) => getUpLine(object, offOf), observation: (offOf) => observationGetUpLine(object, offOf) }, partnerId);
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

	const highlight = (highlightedIndex: number) => changeCard({ highlightedIndex });
	const moveHighlight = (step: number) => {
		if (!card || !cardView) return;
		const { length } = cardView.rows;
		if (length > 0) highlight((card.highlightedIndex + step + length) % length);
	};
	const toggleCard = (kind: OpenCard['kind'], open: (() => void) | null | undefined) => (card?.kind === kind ? closeCard : open);
	const zone = location?.zone;
	useKeyShortcuts({
		inspect: toggleCard('object', focusedObject && (() => openObjectCard(focusedObject.id))),
		aboutPlace: toggleCard('zone', zone && (() => setCard(cardOf('zone', zone.id)))),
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
		attemptRow: activityRowOf(card?.attemptId),
		submitAttempt: async (text) => {
			if (cardObject && card?.attemptId) await begin(cardObject, card.attemptId, { attempt: text });
		},
		cancelAttempt: () => changeCard({ attemptId: null }),
		purchase: cardObject && purchasedRow && purchaseOf(cardObject, purchasedRow, inventory),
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
