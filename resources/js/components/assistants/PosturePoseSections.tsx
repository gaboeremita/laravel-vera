import { useState } from 'react';
import type { PoseInForm, PoseLibrary } from '../../hooks/useAssistantPoses.ts';
import type { Posture } from '../../types/assistants.ts';
import WorldMotionPoseEditor from '../world/residents/WorldMotionPoseEditor.tsx';
import { isWorldMotionPose, POSTURES, WORLD_MOTION_POSES } from '../world/residents/worldMotionPoses.ts';
import DefaultPoseEditor from './DefaultPoseEditor.tsx';
import PoseEditor from './PoseEditor.tsx';

/**
 * An assistant's poses, grouped by the posture they are made for. Each
 * posture has its own default pose, held while the assistant is in it, and
 * some have motion poses for living in a world. `library` is what
 * useSavedPoses or useStagedPoses returns.
 */
export default function PosturePoseSections({ library }: { library: PoseLibrary }) {
	const [posture, setPosture] = useState<Posture>('standing');
	const inPosture = library.poses.filter((pose) => pose.posture === posture);
	const defaultPose: PoseInForm = inPosture.find((pose) => pose.name === 'default') ?? { name: 'default', posture };
	const ownPoses = inPosture.filter((pose) => pose.name !== 'default' && !isWorldMotionPose(pose));
	const label = POSTURES.find(({ key }) => key === posture)?.label ?? posture;

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap gap-2">
				{POSTURES.map(({ key, label: postureLabel }) => (
					<button
						key={key}
						type="button"
						onClick={() => setPosture(key)}
						aria-pressed={posture === key}
						className={`px-3 py-1 text-[0.65rem] tracking-[0.1em] uppercase border transition-colors cursor-pointer ${
							posture === key ? 'border-accent text-accent bg-bg-1' : 'border-line-1 text-fg-3 hover:border-fg-3'
						}`}
					>
						{postureLabel} ({library.poses.filter((pose) => pose.posture === key && pose.name !== 'default').length})
					</button>
				))}
			</div>

			<DefaultPoseEditor
				key={posture}
				pose={defaultPose}
				hint={posture === 'standing' ? 'used when nothing else is triggered — optional' : `held while ${posture}; the standing default is used when this is empty — optional`}
				library={library}
			/>

			{WORLD_MOTION_POSES.some((definition) => definition.posture === posture) && (
				<WorldMotionPoseEditor key={`motion-${posture}`} posture={posture} poses={inPosture} library={library} />
			)}

			<PoseEditor label={`${label} Poses`} poses={ownPoses.filter((pose) => !pose.restricted)} traits={{ posture, restricted: false }} library={library} />
			<PoseEditor label={`Restricted ${label} Poses`} poses={ownPoses.filter((pose) => pose.restricted)} traits={{ posture, restricted: true }} library={library} />
		</div>
	);
}
