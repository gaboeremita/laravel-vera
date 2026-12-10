import { useMemo } from 'react';
import { FAKE_SPARKLE_COLOR, SPARKLE_COLOR } from '../../../utils/hologram.js';
import { OffscreenIndicatorTracker } from '../environment/OffscreenIndicator.jsx';
import NameTags from './NameTags.jsx';
import ResidentController from './ResidentController.jsx';
import ThoughtBubble from './ThoughtBubble.jsx';
import { homeState } from './residentHome.js';

const NOTHING = [];

/** The residents of the region the player is in, with their names and what they think and say over their heads. */
export default function WorldResidents({ world, environment, live, session, isPaused, chatResidentId, thoughts, speech, offscreenIndicatorRef, onVoice }) {
	const { residentPositions } = live;
	const { residents, layout } = world;
	const { residentStates = {}, shimmeringResidentIds = NOTHING, fakeShimmeringResidentIds = NOTHING } = session ?? {};
	const homeStates = useMemo(() => new Map(residents.map((resident) => [resident.id, homeState(resident, layout)])), [residents, layout]);
	const shimmerOf = (residentId) => {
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
