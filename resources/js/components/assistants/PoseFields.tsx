import { useId, useState } from 'react';
import type { PoseInForm, PoseLibrary } from '../../hooks/useAssistantPoses.ts';
import type { ExpressionWeight } from '../../types/assistants.ts';
import { FileUploadField } from '../common/fields/UploadFields.tsx';
import type { FileUploadFieldProps } from '../common/fields/UploadFields.tsx';
import { EXPRESSION_SUGGESTIONS } from '../../utils/vrmExpressions.ts';

interface SavePoseButtonProps {
	onSave: () => Promise<void>;
	disabled?: boolean;
	label?: string;
	busyLabel?: string;
}

interface PoseAnimationFieldProps {
	pose: PoseInForm;
	onUpload: PoseLibrary['uploadAnimation'];
	onDelete: PoseLibrary['deleteAnimation'];
}

const INPUT = 'bg-bg-0 border border-line-1 text-accent text-xs px-2 py-1 outline-none focus:border-accent/50 transition-colors';

function percentFrom(text: string) {
	const percent = Number(text);
	return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
}

/** A list of facial expressions, each with how strong it is in percent. */
export function BlendshapeRows({ rows, onChange }: { rows: ExpressionWeight[]; onChange: (rows: ExpressionWeight[]) => void }) {
	const suggestionsId = useId();
	const updateRow = (index: number, changes: Partial<ExpressionWeight>) => onChange(rows.map((row, position) => (position === index ? { ...row, ...changes } : row)));

	return (
		<div className="space-y-1.5">
			<datalist id={suggestionsId}>
				{EXPRESSION_SUGGESTIONS.map((name) => <option key={name} value={name} />)}
			</datalist>
			{rows.map((row, index) => (
				<div key={index} className="flex items-center gap-1.5">
					<input
						type="text"
						list={suggestionsId}
						value={row.expression}
						onChange={(event) => updateRow(index, { expression: event.target.value })}
						placeholder="expression"
						aria-label="Expression"
						className={`flex-1 min-w-0 ${INPUT}`}
					/>
					<input
						type="number"
						min={0}
						max={100}
						value={row.weight}
						onChange={(event) => updateRow(index, { weight: percentFrom(event.target.value) })}
						aria-label="Strength in percent"
						className={`w-16 ${INPUT}`}
					/>
					<span className="text-fg-3 text-xs">%</span>
					<button type="button" onClick={() => onChange(rows.filter((_, position) => position !== index))} aria-label="Remove the expression" className="text-danger text-xs cursor-pointer shrink-0">
						✕
					</button>
				</div>
			))}
			<button
				type="button"
				onClick={() => onChange([...rows, { expression: '', weight: 100 }])}
				className="text-success text-[0.65rem] tracking-[0.1em] cursor-pointer hover:text-success/80 transition-colors"
			>
				+ ADD EXPRESSION
			</button>
		</div>
	);
}

/** Saves the form of one pose. `onSave` returns a promise, and the button waits for it. */
export function SavePoseButton({ onSave, disabled = false, label = 'SAVE', busyLabel = 'SAVING...' }: SavePoseButtonProps) {
	const [isSaving, setIsSaving] = useState(false);
	const isOff = isSaving || disabled;

	const save = async () => {
		setIsSaving(true);
		try {
			await onSave();
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<button type="button" onClick={() => void save()} disabled={isOff} className={`px-3 py-1 text-[0.65rem] tracking-[0.1em] transition-colors ${isOff ? 'bg-bg-3 text-fg-3 cursor-default' : 'button-success cursor-pointer'}`}>
			{isSaving ? busyLabel : label}
		</button>
	);
}

/** The animation file of one pose; every other attribute goes to the upload field. */
export function AnimationField({ filename, ...field }: Omit<FileUploadFieldProps, 'label' | 'accept' | 'uploadLabel'>) {
	return <FileUploadField label="Animation File (.vrma / .fbx)" accept=".vrma,.fbx" uploadLabel="UPLOAD ANIMATION" filename={filename} {...field} />;
}

/** The animation file a kept pose has, if any, with its name. */
export function PoseAnimationField({ pose, onUpload, onDelete }: PoseAnimationFieldProps) {
	const filename = pose.animation_original_name ?? (pose.animation_url ? decodeURIComponent(pose.animation_url.split('/').pop() ?? '') : null);

	return <AnimationField filename={filename} deleteQuestion={`Delete the animation file for "${pose.name}"?`} onUpload={(file) => onUpload(pose, file)} onDelete={() => onDelete(pose)} />;
}
