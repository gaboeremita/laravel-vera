import { useCallback, useEffect, useRef } from 'react';
import { route } from 'ziggy-js';
import type { Point } from '../../types/world.ts';
import { api, errorStatus, readJson } from '../../utils/api.ts';
import type { LiveWorld } from './useLiveWorld.ts';

const SAVE_EVERY_MS = 10000;

interface WorldSavingOptions {
	worldId: number | string;
	sessionId: number | string | null;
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
export default function useWorldSaving({ worldId, sessionId, live, onSessionGone }: WorldSavingOptions): WorldSaving {
	const { residentCommands } = live;
	const playerPosition = useRef<Point | null>(null);

	const setPlayerPosition = useCallback((position: Point | null) => {
		playerPosition.current = position;
	}, []);

	const savePlayer = useCallback(async () => {
		if (!sessionId || !playerPosition.current) return;
		try {
			await readJson(await api.put(route('worlds.sessions.position.update', { world: worldId, session: sessionId }), { position: playerPosition.current }));
		} catch (error) {
			if (errorStatus(error) === 404) onSessionGone();
			else console.error("[useWorldSaving] could not save the player's position", error);
		}
	}, [worldId, sessionId, onSessionGone]);

	const saveResidents = useCallback(async () => {
		if (!sessionId) return;
		await Promise.all([...residentCommands.current].map(async ([residentId, commands]) => {
			try {
				await readJson(await api.put(route('worlds.sessions.residents.state.update', { world: worldId, session: sessionId, resident: residentId }), commands.state()));
			} catch (error) {
				console.error(`[useWorldSaving] could not save resident ${residentId}'s state`, error);
			}
		}));
	}, [worldId, sessionId, residentCommands]);

	useEffect(() => {
		playerPosition.current = null;
	}, [sessionId]);

	useEffect(() => {
		if (!sessionId) return undefined;
		const saveAll = () => {
			void savePlayer();
			void saveResidents();
		};
		const interval = setInterval(saveAll, SAVE_EVERY_MS);
		return () => {
			clearInterval(interval);
			saveAll();
		};
	}, [sessionId, savePlayer, saveResidents]);

	return { setPlayerPosition, savePlayer, saveResidents };
}
