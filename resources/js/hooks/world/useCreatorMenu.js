import { useCallback, useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';

const LOG_LENGTH = 20;

/**
 * The Creator menu's state in a world session: whether it is open and
 * unlocked, the overview of the world it shows, and the log of changes made
 * from it. `route` names one of the menu's own endpoints in this session;
 * `run` sends one change, logs it and refreshes the overview;
 * `openResident` opens the menu on the Residents tab with that resident selected.
 */
export default function useCreatorMenu({ worldId, sessionId, initiallyUnlocked, addToast }) {
	const [open, setOpen] = useState(false);
	const [unlockedHere, setUnlockedHere] = useState(false);
	const [overview, setOverview] = useState(null);
	const [refreshKey, setRefreshKey] = useState(0);
	const [log, setLog] = useState([]);
	const [focusedResidentId, setFocusedResidentId] = useState(null);
	const unlocked = initiallyUnlocked || unlockedHere;
	const creatorRoute = useCallback((name, params = {}) => route(`worlds.sessions.creator.${name}`, { world: worldId, session: sessionId, ...params }), [worldId, sessionId]);

	useEffect(() => {
		if (!open || !unlocked || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const loaded = await readJson(await api.get(creatorRoute('show')));
				if (!cancelled) setOverview(loaded);
			} catch (error) {
				if (!cancelled) addToast(error.message || 'Unable to load the Creator menu', 'error');
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [open, unlocked, refreshKey, sessionId, creatorRoute, addToast]);

	const toggle = useCallback(() => {
		setFocusedResidentId(null);
		setOpen((current) => !current);
	}, []);
	const close = useCallback(() => {
		setFocusedResidentId(null);
		setOpen(false);
	}, []);
	const openResident = useCallback((residentId) => {
		setFocusedResidentId(residentId);
		setOpen(true);
	}, []);
	const refresh = useCallback(() => setRefreshKey((current) => current + 1), []);

	const unlock = useCallback(async (password) => {
		try {
			await readJson(await api.post(creatorRoute('unlock'), { password }));
			setUnlockedHere(true);
			return { ok: true, message: null };
		} catch (error) {
			return { ok: false, message: error.message || 'Unable to unlock the Creator menu' };
		}
	}, [creatorRoute]);

	const addLogLine = useCallback((text) => {
		setLog((current) => [{ id: `${Date.now()}-${Math.random()}`, text }, ...current].slice(0, LOG_LENGTH));
	}, []);

	/** Sends a change; resolves to the response body, or to false after toasting why it failed. */
	const run = useCallback(async (text, sendRequest) => {
		try {
			const body = await readJson(await sendRequest());
			addLogLine(text);
			refresh();
			return body;
		} catch (error) {
			addToast(error.message || `Couldn't finish "${text}"`, 'error');
			return false;
		}
	}, [addLogLine, refresh, addToast]);

	return { open, toggle, close, openResident, focusedResidentId, unlocked, unlock, overview, log, addLogLine, run, route: creatorRoute };
}
