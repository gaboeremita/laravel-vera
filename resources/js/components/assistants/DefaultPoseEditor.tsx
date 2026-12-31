import { useState } from 'react';
import type { PoseInForm, PoseLibrary } from '../../hooks/useAssistantPoses.ts';
import useExpressionRows from '../../hooks/useExpressionRows.ts';
import { BlendshapeRows, PoseAnimationField, SavePoseButton } from './PoseFields.tsx';

/**
 * The pose an assistant holds in a posture when no other one plays. It is
 * always named "default" and can't be deleted, and without expressions and
 * an animation the avatar keeps its built-in idle.
 */
export default function DefaultPoseEditor({ pose, hint, library }: { pose: PoseInForm; hint: string; library: PoseLibrary }) {
	const [isOpen, setIsOpen] = useState(false);
	const { rows, setRows, expressions, discardEdits } = useExpressionRows(pose);

	const save = async () => {
		if (await library.update(pose, { blendshapes: expressions })) discardEdits();
	};

	return (
		<div className="space-y-2">
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">
				Default Pose <span className="text-fg-3 normal-case">({hint})</span>
			</p>

			<div className="border border-line-1 bg-bg-1">
				<button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="w-full flex items-center gap-2 p-3 cursor-pointer text-left">
					<span className={`text-fg-3 text-[0.6rem] transition-transform shrink-0 ${isOpen ? 'rotate-90' : ''}`}>▸</span>
					<span className="flex-1 min-w-0 truncate text-accent text-[0.7rem] tracking-[0.05em]">default</span>
				</button>

				{isOpen && (
					<div className="p-3 pt-0 space-y-2">
						<BlendshapeRows rows={rows} onChange={setRows} />
						<div className="flex justify-end"><SavePoseButton onSave={save} /></div>
						<PoseAnimationField pose={pose} onUpload={library.uploadAnimation} onDelete={library.deleteAnimation} />
					</div>
				)}
			</div>
		</div>
	);
}
