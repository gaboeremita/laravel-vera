import { useState } from 'react';
import type { NewPose, PoseInForm, PoseLibrary } from '../../hooks/useAssistantPoses.ts';
import useExpressionRows from '../../hooks/useExpressionRows.ts';
import type { ExpressionWeight, Posture } from '../../types/assistants.ts';
import { DeleteConfirmation } from '../common/ConfirmationModal.tsx';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import { POSTURES } from '../world/residents/worldMotionPoses.ts';
import { AnimationField, BlendshapeRows, PoseAnimationField, SavePoseButton } from './PoseFields.tsx';

interface PoseRowProps {
	pose: PoseInForm;
	library: PoseLibrary;
	onDelete: () => void;
}

interface NewPoseFormProps {
	onAdd: (pose: Omit<NewPose, 'posture' | 'restricted'>) => ReturnType<PoseLibrary['add']>;
	onClose: () => void;
}

interface PoseEditorProps {
	label: string;
	poses: PoseInForm[];
	traits: Pick<NewPose, 'posture' | 'restricted'>;
	library: PoseLibrary;
}

const NEW_ROWS: ExpressionWeight[] = [{ expression: '', weight: 100 }];

/** One pose, with what the user changed in it on top until it is saved. */
function PoseRow({ pose, library, onDelete }: PoseRowProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [edits, setEdits] = useState<Partial<PoseInForm>>({});
	const { rows, setRows, expressions, discardEdits } = useExpressionRows(pose);
	const { name, posture, hold } = { ...pose, ...edits };
	const change = (changes: Partial<PoseInForm>) => setEdits((current) => ({ ...current, ...changes }));

	const save = async () => {
		if (!await library.update(pose, { name: name.trim(), posture, hold: Boolean(hold), blendshapes: expressions })) return;
		setEdits({});
		discardEdits();
	};

	return (
		<div className="border border-line-1 bg-bg-1">
			<div className="w-full flex items-center gap-2 p-3">
				<button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="flex-1 min-w-0 flex items-center gap-2 cursor-pointer text-left">
					<span className={`text-fg-3 text-[0.6rem] transition-transform shrink-0 ${isOpen ? 'rotate-90' : ''}`}>▸</span>
					<span className="flex-1 min-w-0 truncate text-accent text-[0.7rem] tracking-[0.05em]">{pose.name}</span>
				</button>
				<button type="button" onClick={onDelete} className="text-danger text-[0.65rem] cursor-pointer shrink-0">✕ DELETE</button>
			</div>

			{isOpen && (
				<div className="p-3 pt-0 space-y-2">
					<div className="flex gap-2">
						<input
							type="text"
							value={name}
							onChange={(event) => change({ name: event.target.value })}
							aria-label="Name"
							className="flex-1 min-w-0 bg-bg-0 border border-line-1 text-accent text-[0.7rem] tracking-[0.05em] px-2 py-1 outline-none focus:border-accent/50 transition-colors"
						/>
						<select
							value={posture}
							onChange={(event) => change({ posture: event.target.value as Posture })}
							aria-label="Posture"
							className="bg-bg-0 border border-line-1 text-fg-2 text-[0.7rem] tracking-[0.05em] px-2 py-1 outline-none focus:border-accent/50 transition-colors cursor-pointer"
						>
							{POSTURES.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
						</select>
					</div>
					<BlendshapeRows rows={rows} onChange={setRows} />
					<CheckboxField label="Hold pose" checked={hold} onChange={(checked) => change({ hold: checked })} />
					<div className="flex justify-end"><SavePoseButton onSave={save} disabled={!name.trim()} /></div>
					<PoseAnimationField pose={pose} onUpload={library.uploadAnimation} onDelete={library.deleteAnimation} />
				</div>
			)}
		</div>
	);
}

function NewPoseForm({ onAdd, onClose }: NewPoseFormProps) {
	const [name, setName] = useState('');
	const [rows, setRows] = useState(NEW_ROWS);
	const [file, setFile] = useState<File | null>(null);
	const [hold, setHold] = useState(false);

	const add = async () => {
		if (await onAdd({ name: name.trim(), blendshapes: rows.filter(({ expression }) => expression.trim()), file, hold })) onClose();
	};

	return (
		<div className="border border-line-1 bg-bg-1 p-3 space-y-2">
			<input
				type="text"
				value={name}
				onChange={(event) => setName(event.target.value)}
				aria-label="Name"
				className="w-full bg-bg-0 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
				placeholder="e.g. spin"
				autoFocus
			/>
			<BlendshapeRows rows={rows} onChange={setRows} />
			<CheckboxField label="Hold pose" checked={hold} onChange={setHold} />
			<AnimationField filename={file?.name ?? null} onUpload={setFile} onDelete={() => setFile(null)} />
			<div className="flex justify-end gap-2">
				<button type="button" onClick={onClose} className="px-3 py-1 text-[0.65rem] tracking-[0.1em] border border-line-1 text-fg-3 cursor-pointer hover:text-fg-1 transition-colors">CANCEL</button>
				<SavePoseButton onSave={add} disabled={!name.trim()} label="ADD" busyLabel="ADDING..." />
			</div>
		</div>
	);
}

/**
 * Poses of an assistant, each with facial expressions, an animation file, or
 * both. `library` holds the changes to them, and `traits` what a pose added
 * here gets besides what the user fills in.
 */
export default function PoseEditor({ label, poses, traits, library }: PoseEditorProps) {
	const [isAdding, setIsAdding] = useState(false);
	const [poseToDelete, setPoseToDelete] = useState<PoseInForm | null>(null);

	const deletePose = (pose: PoseInForm) => {
		void library.remove(pose);
		setPoseToDelete(null);
	};

	return (
		<div className="space-y-3">
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">{label} ({poses.length})</p>

			<div className="space-y-2">
				{poses.map((pose) => <PoseRow key={pose.id} pose={pose} library={library} onDelete={() => setPoseToDelete(pose)} />)}

				{isAdding ? (
					<NewPoseForm onAdd={(pose) => library.add({ ...traits, ...pose })} onClose={() => setIsAdding(false)} />
				) : (
					<button
						type="button"
						onClick={() => setIsAdding(true)}
						className="w-full border border-dashed border-line-1 py-2 flex items-center justify-center text-success text-[0.7rem] tracking-[0.1em] cursor-pointer hover:border-success/50 hover:bg-bg-1 transition-colors"
					>
						+ ADD POSE
					</button>
				)}
			</div>

			{poseToDelete && <DeleteConfirmation title="Delete pose" message={`Delete pose "${poseToDelete.name}"?`} onConfirm={() => deletePose(poseToDelete)} onCancel={() => setPoseToDelete(null)} />}
		</div>
	);
}
