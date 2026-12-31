import { useMemo } from 'react';
import type { RefObject } from 'react';
import { FAKE_SPARKLE_COLOR, SPARKLE_COLOR } from '../../../utils/hologram.ts';
import { OffscreenIndicatorTracker } from '../environment/OffscreenIndicator.tsx';
import NameTags from './NameTags.tsx';
import ResidentController from './ResidentController.tsx';
import ThoughtBubble from './ThoughtBubble.tsx';
import { homeState } from './residentHome.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { CurrentWorld, WorldSession } from '../../../types/world.ts';
import type { LoadedEnvironment } from '../environment/WorldEnvironment.tsx';

const NOTHING: never[] = [];

interface WorldResidentsProps {
	world: CurrentWorld;
	environment: LoadedEnvironment;
	live: LiveWorld;
	session: WorldSession | null;
	isPaused: boolean;
	chatResidentId: number | null;
	thoughts: Record<number, string | null>;
	speech: Record<number, string | null>;
	offscreenIndicatorRef: RefObject<HTMLDivElement | null>;
	onVoice: (seconds: number) => void;
}

/** The residents of the region the player is in, with their names and what they think and say over their heads. */
export default function WorldResidents({ world, environment, live, session, isPaused, chatResidentId, thoughts, speech, offscreenIndicatorRef, onVoice }: WorldResidentsProps) {
	const { residentPositions } = live;
	const { residents, layout } = world;
	const residentStates = session?.residentStates;
	const shimmeringResidentIds: number[] = session?.shimmeringResidentIds ?? NOTHING;
	const fakeShimmeringResidentIds: number[] = session?.fakeShimmeringResidentIds ?? NOTHING;
	const homeStates = useMemo(() => new Map(residents.map((resident) => [resident.id, homeState(resident, layout)])), [residents, layout]);
	const shimmerOf = (residentId: number) => {
		if (shimmeringResidentIds.includes(residentId)) return SPARKLE_COLOR;
		return fakeShimmeringResidentIds.includes(residentId) ? FAKE_SPARKLE_COLOR : null;
	};

	return (
		<>
			{residents.map((resident) => (
				<ResidentController
					key={resident.id}
					resident={resident}
					layout={layout}
					savedState={residentStates?.[resident.id] ?? homeStates.get(resident.id)}
					live={live}
					collisionWorld={environment.collisionWorld}
					isPaused={isPaused}
					isChatting={resident.id === chatResidentId}
					shimmerColor={shimmerOf(resident.id)}
					onVoice={onVoice}
				/>
			))}
			<NameTags residents={residents} residentPositions={residentPositions} activeResidentId={chatResidentId} />
			<ThoughtBubble thoughts={thoughts} residentPositions={residentPositions} />
			<ThoughtBubble thoughts={speech} residentPositions={residentPositions} variant="speech" />
			<OffscreenIndicatorTracker residentPositions={residentPositions} activeResidentId={chatResidentId} indicatorRef={offscreenIndicatorRef} />
		</>
	);
}
