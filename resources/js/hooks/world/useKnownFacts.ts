import { useCallback, useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import type { KnownFact } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

interface KnownFacts {
	knownFacts: KnownFact[];
	applyLearnedFacts: (learnedFacts: KnownFact[] | null | undefined) => void;
	forgetFact: (factId: number) => void;
}

/** The facts the player knows in a session. Any response carrying `learnedFacts` is passed to applyLearnedFacts, which toasts each new one. */
export default function useKnownFacts(worldId: number | string, sessionId: number | string | null): KnownFacts {
	const dispatch = useAppDispatch();
	const [knownFacts, setKnownFacts] = useState<KnownFact[]>([]);

	useEffect(() => {
		if (!worldId || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const loaded = await readJson<KnownFact[]>(await api.get(route('worlds.sessions.known-facts.index', { world: worldId, session: sessionId })));
				if (!cancelled) setKnownFacts(loaded);
			} catch {
				dispatch(toastShown('Failed to load what you have learned', 'error'));
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [worldId, sessionId, dispatch]);

	const applyLearnedFacts = useCallback((learnedFacts: KnownFact[] | null | undefined) => {
		if (!learnedFacts?.length) return;
		learnedFacts.forEach((fact) => dispatch(toastShown(`You learned something: ${fact.topic}`, 'info')));
		setKnownFacts((current) => [...learnedFacts, ...current.filter((fact) => !learnedFacts.some((learned) => learned.factId === fact.factId))]);
	}, [dispatch]);

	const forgetFact = useCallback((factId: number) => setKnownFacts((current) => current.filter((fact) => fact.factId !== factId)), []);

	return { knownFacts, applyLearnedFacts, forgetFact };
}
