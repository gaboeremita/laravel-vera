import { useCallback, useEffect, useRef } from 'react';
import type { Point } from '../../types/world.ts';
import { errorStatus } from '../../utils/api.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { sessionsApi } from '../../store/world/sessions.ts';
import type { SessionIds } from '../../store/world/sessions.ts';
import type { LiveWorld } from './useLiveWorld.ts';

const SAVE_EVERY_MS = 10000;

interface WorldSavingOptions {
	sessionIds: SessionIds | null;
	live: LiveWorld;
	onSessionGone: () => void;
}

export interface WorldSaving {
	setPlayerPosition: (position: Point | null) => void;
	savePlayer: () => Promise<void>;
	saveResidents: () => Promise<void>;
}

/**
 * Keeps the session's saved positions current: the player's and, with
 * everything else about their bodies, the residents'. Both are saved every
 * ten seconds and when the session is left.
 */
export default function useWorldSaving({ sessionIds, live, onSessionGone }: WorldSavingOptions): WorldSaving {
	const dispatch = useAppDispatch();
	const { residentCommands } = live;
	const playerPosition = useRef<Point | null>(null);

	const setPlayerPosition = useCallback((position: Point | null) => {
		playerPosition.current = position;
	}, []);

	const savePlayer = useCallback(async () => {
		if (!sessionIds || !playerPosition.current) return;
		const { error } = await dispatch(sessionsApi.endpoints.savePlayerPosition.initiate({ ...sessionIds, position: playerPosition.current }, { track: false }));
		if (errorStatus(error) === 404) onSessionGone();
	}, [sessionIds, onSessionGone, dispatch]);

	const saveResidents = useCallback(async () => {
		if (!sessionIds) return;
		await Promise.all([...residentCommands.current].map(async ([residentId, commands]) => {
			await dispatch(sessionsApi.endpoints.saveResidentState.initiate({ ...sessionIds, residentId, state: commands.state() }, { track: false }));
		}));
	}, [sessionIds, residentCommands, dispatch]);

	useEffect(() => {
		playerPosition.current = null;
	}, [sessionIds]);

	useEffect(() => {
		if (!sessionIds) return undefined;
		const saveAll = () => {
			void savePlayer();
			void saveResidents();
		};
		const interval = setInterval(saveAll, SAVE_EVERY_MS);
		return () => {
			clearInterval(interval);
			saveAll();
		};
	}, [sessionIds, savePlayer, saveResidents]);

	return { setPlayerPosition, savePlayer, saveResidents };
}
