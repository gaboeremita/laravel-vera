import type { PoseInForm, PoseLibrary } from '../../../hooks/useAssistantPoses.ts';
import useExpressionRows from '../../../hooks/useExpressionRows.ts';
import type { Posture } from '../../../types/assistants.ts';
import { BlendshapeRows, PoseAnimationField, SavePoseButton } from '../../assistants/PoseFields.tsx';
import { findWorldMotionPose, WORLD_MOTION_POSES } from './worldMotionPoses.ts';
import type { MotionPoseDefinition } from './worldMotionPoses.ts';

interface MotionPoseCardProps {
	definition: MotionPoseDefinition;
	pose: PoseInForm | null;
	library: PoseLibrary;
}

interface WorldMotionPoseEditorProps {
	posture: Posture;
	poses: PoseInForm[];
	library: PoseLibrary;
}

function MotionPoseCard({ definition, pose, library }: MotionPoseCardProps) {
	const { rows, setRows, expressions, discardEdits } = useExpressionRows(pose);
	const addPose = (file: File | null = null) => library.add({ name: definition.name, posture: definition.posture, blendshapes: expressions, file });

	const save = async () => {
		if (await (pose ? library.update(pose, { blendshapes: expressions }) : addPose())) discardEdits();
	};
	const upload = async (_: PoseInForm, file: File) => {
		if (pose) await library.uploadAnimation(pose, file);
		else if (await addPose(file)) discardEdits();
	};

	return (
		<div className="border border-line-1 bg-bg-1 p-3 space-y-3">
			<div>
				<p className="text-accent text-[0.7rem] tracking-[0.05em]">{definition.label}</p>
				<p className="mt-1 text-fg-3 text-xs">{definition.description}</p>
			</div>
			<BlendshapeRows rows={rows} onChange={setRows} />
			<div className="flex justify-end"><SavePoseButton onSave={save} label="SAVE EXPRESSIONS" /></div>
			<PoseAnimationField pose={pose ?? definition} onUpload={upload} onDelete={library.deleteAnimation} />
		</div>
	);
}

/** The optional poses an assistant uses only while they live in a world, such as walking and talking. */
export default function WorldMotionPoseEditor({ posture, poses, library }: WorldMotionPoseEditorProps) {
	return (
		<div className="space-y-3">
			<div>
				<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">World Motion Poses</p>
				<p className="mt-1 text-fg-3 text-xs">Optional. Used only while this avatar is a world resident.</p>
			</div>
			<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
				{WORLD_MOTION_POSES.filter((definition) => definition.posture === posture).map((definition) => (
					<MotionPoseCard key={definition.key} definition={definition} pose={findWorldMotionPose(poses, definition.key)} library={library} />
				))}
			</div>
		</div>
	);
}
