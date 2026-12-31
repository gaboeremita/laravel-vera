import { useCallback, useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import type { RouteList } from 'ziggy-js';
import type { EndedQuestStatus } from '../../types/quests.ts';
import type { ExchangedItem, Point, Zone } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

const LOG_LENGTH = 20;

type EndpointOf<RouteName> = RouteName extends `worlds.sessions.creator.${infer Endpoint}` ? Endpoint : never;

/** The name of one of the Creator menu's own endpoints. */
export type CreatorEndpoint = EndpointOf<keyof RouteList>;

export interface CreatorObject {
	id: string;
	name: string;
	blocks: boolean;
	passable: boolean;
	activities: { id: string; name: string; responses: { index: number; summary: string }[] }[];
}

export interface CreatorRegion {
	id: number;
	name: string;
	zones: Pick<Zone, 'id' | 'name' | 'parentId' | 'outline'>[];
	passages: { id: string; name: string }[];
	objects: CreatorObject[];
}

export interface CreatorResident {
	id: number;
	name: string;
	portraitUrl: string | null;
	regionId: number;
	position: Point | null;
	zoneName: string | null;
	frozen: boolean;
	sentiments: Record<string, number>;
	recentActivities: { verb: string; target: string | null; reason: string | null; outcome: string | null; at: string }[];
}

export interface CreatorQuest {
	id: number;
	title: string;
	status: 'none' | 'available' | 'active' | EndedQuestStatus;
	beats: { id: string; text: string; finished: boolean }[];
	flags: string[];
}

export interface CreatorFact {
	id: number;
	label: string;
	known: boolean;
}

/** Everything the Creator menu shows about a world and one session of it. */
export interface CreatorOverview {
	regions: CreatorRegion[];
	spawn: { regionId: number | null; passageId: string | null };
	residents: CreatorResident[];
	sentimentNames: string[];
	quests: CreatorQuest[];
	facts: CreatorFact[];
	items: { id: number; name: string; cardImageUrl: ExchangedItem['cardImageUrl'] }[];
	credits: number | null;
}

/** Whose inventory the creator looks into or changes. */
export type InventoryHolder =
	| { type: 'player' }
	| { type: 'resident'; residentId: number }
	| { type: 'object'; regionId: number; objectId: string };

type CreatorParams = Record<string, number | string | InventoryHolder>;

export interface CreatorLogEntry {
	id: string;
	text: string;
}

export interface UnlockResult {
	ok: boolean;
	message: string | null;
}

interface CreatorMenuOptions {
	worldId: number | string;
	sessionId: number | string | null;
	initiallyUnlocked: boolean;
}

export interface CreatorMenuState {
	open: boolean;
	toggle: () => void;
	close: () => void;
	openResident: (residentId: number) => void;
	focusedResidentId: number | null;
	unlocked: boolean;
	unlock: (password: string) => Promise<UnlockResult>;
	overview: CreatorOverview | null;
	log: CreatorLogEntry[];
	addLogLine: (text: string) => void;
	/** Sends a change; resolves to the response body, or to false after toasting why it failed. */
	run: <Body>(text: string, sendRequest: () => Promise<Response>) => Promise<Body | false>;
	route: (endpoint: CreatorEndpoint, params?: CreatorParams) => string;
}

/**
 * The Creator menu's state in a world session: whether it is open and
 * unlocked, the overview of the world it shows, and the log of changes made
 * from it. `route` names one of the menu's own endpoints in this session;
 * `run` sends one change, logs it and refreshes the overview;
 * `openResident` opens the menu on the Residents tab with that resident selected.
 */
export default function useCreatorMenu({ worldId, sessionId, initiallyUnlocked }: CreatorMenuOptions): CreatorMenuState {
	const dispatch = useAppDispatch();
	const [open, setOpen] = useState(false);
	const [unlockedHere, setUnlockedHere] = useState(false);
	const [overview, setOverview] = useState<CreatorOverview | null>(null);
	const [refreshKey, setRefreshKey] = useState(0);
	const [log, setLog] = useState<CreatorLogEntry[]>([]);
	const [focusedResidentId, setFocusedResidentId] = useState<number | null>(null);
	const unlocked = initiallyUnlocked || unlockedHere;
	const creatorRoute = useCallback((endpoint: CreatorEndpoint, params: CreatorParams = {}) => {
		if (sessionId === null) throw new Error('The Creator menu needs an open session');
		return route(`worlds.sessions.creator.${endpoint}`, { world: worldId, session: sessionId, ...params });
	}, [worldId, sessionId]);

	useEffect(() => {
		if (!open || !unlocked || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const loaded = await readJson<CreatorOverview>(await api.get(creatorRoute('show')));
				if (!cancelled) setOverview(loaded);
			} catch (error) {
				if (!cancelled) dispatch(toastShown(failureReason(error, 'Unable to load the Creator menu'), 'error'));
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [open, unlocked, refreshKey, sessionId, creatorRoute, dispatch]);

	const toggle = useCallback(() => {
		setFocusedResidentId(null);
		setOpen((current) => !current);
	}, []);
	const close = useCallback(() => {
		setFocusedResidentId(null);
		setOpen(false);
	}, []);
	const openResident = useCallback((residentId: number) => {
		setFocusedResidentId(residentId);
		setOpen(true);
	}, []);
	const refresh = useCallback(() => setRefreshKey((current) => current + 1), []);

	const unlock = useCallback(async (password: string) => {
		try {
			await readJson(await api.post(creatorRoute('unlock'), { password }));
			setUnlockedHere(true);
			return { ok: true, message: null };
		} catch (error) {
			return { ok: false, message: failureReason(error, 'Unable to unlock the Creator menu') };
		}
	}, [creatorRoute]);

	const addLogLine = useCallback((text: string) => {
		setLog((current) => [{ id: `${Date.now()}-${Math.random()}`, text }, ...current].slice(0, LOG_LENGTH));
	}, []);

	const run = useCallback(async <Body>(text: string, sendRequest: () => Promise<Response>): Promise<Body | false> => {
		try {
			const body = await readJson<Body>(await sendRequest());
			addLogLine(text);
			refresh();
			return body;
		} catch (error) {
			dispatch(toastShown(failureReason(error, `Couldn't finish "${text}"`), 'error'));
			return false;
		}
	}, [addLogLine, refresh, dispatch]);

	return { open, toggle, close, openResident, focusedResidentId, unlocked, unlock, overview, log, addLogLine, run, route: creatorRoute };
}
