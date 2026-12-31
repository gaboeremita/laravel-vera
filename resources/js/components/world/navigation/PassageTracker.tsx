import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { createPassageTrigger } from './passageTrigger.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { Passage } from '../../../types/world.ts';
import type { PassageTrigger } from './passageTrigger.ts';

const CHECK_INTERVAL_SECONDS = 0.1;

interface PassageTrackerProps {
	passages: Passage[];
	linkedPassageIds: Set<string>;
	playerState: LiveWorld['playerState'];
	enabled: boolean;
	onEnter: (passage: Passage) => void;
}

/** Reports the linked passage the user walks into. */
export default function PassageTracker({ passages, linkedPassageIds, playerState, enabled, onEnter }: PassageTrackerProps) {
	const trigger = useRef<PassageTrigger>(null);
	const sinceCheck = useRef(CHECK_INTERVAL_SECONDS);

	useEffect(() => {
		trigger.current = createPassageTrigger(passages, linkedPassageIds);
	}, [passages, linkedPassageIds]);

	useFrame((_, delta) => {
		if (!enabled || !trigger.current || passages.length === 0) return;
		sinceCheck.current += delta;
		if (sinceCheck.current < CHECK_INTERVAL_SECONDS) return;
		sinceCheck.current = 0;
		const foot = playerState.current?.footPosition;
		if (!foot) return;
		const passage = trigger.current.update(foot);
		if (passage) onEnter(passage);
	});

	return null;
}
