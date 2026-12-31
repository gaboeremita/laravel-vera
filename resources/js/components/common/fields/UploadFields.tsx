import { useRef, useState } from 'react';
import type { ChangeEvent, ReactNode, Ref } from 'react';
import { DeleteConfirmation } from '../ConfirmationModal.tsx';

const LABEL = 'text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block';
const BUTTON = 'text-[0.65rem] tracking-[0.1em] px-3 py-1 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';

interface HiddenFileInputProps {
	ref: Ref<HTMLInputElement>;
	accept?: string;
	multiple?: boolean;
	onPick: (files: [File, ...File[]]) => void;
}

interface ImageUploadFieldProps {
	label: string;
	hint?: ReactNode;
	isRequired?: boolean;
	previewUrl: string | null | undefined;
	isUploading?: boolean;
	onUpload: (file: File) => void;
}

export interface FileUploadFieldProps {
	label: string;
	hint?: ReactNode;
	accept?: string;
	filename: string | null | undefined;
	uploadLabel: string;
	canReplace?: boolean;
	deleteQuestion?: string | null;
	onUpload: (file: File) => unknown;
	onDelete: () => unknown;
}

/** A hidden file input, which gives the chosen files as a list and forgets them, so the same ones can be picked again. */
export function HiddenFileInput({ ref, accept, multiple = false, onPick }: HiddenFileInputProps) {
	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const [first, ...others] = event.target.files ?? [];
		event.target.value = '';
		if (first) onPick([first, ...others]);
	};

	return <input ref={ref} type="file" accept={accept} multiple={multiple} onChange={handleChange} className="hidden" />;
}

/** A picture the user changes by clicking on it. */
export function ImageUploadField({ label, hint = null, isRequired = false, previewUrl, isUploading = false, onUpload }: ImageUploadFieldProps) {
	const inputRef = useRef<HTMLInputElement>(null);

	return (
		<div className="space-y-2">
			<p className={LABEL}>
				{label} {isRequired && <span className="text-danger">*</span>}{hint && <span className="text-fg-3 normal-case">({hint})</span>}
			</p>
			<button
				type="button"
				aria-label={label}
				onClick={() => inputRef.current?.click()}
				className="w-24 h-24 border border-dashed border-line-1 flex items-center justify-center cursor-pointer hover:border-accent/50 transition-colors overflow-hidden"
			>
				{previewUrl ? (
					<img src={previewUrl} alt={label} className="w-full h-full object-cover object-top" />
				) : (
					<span className="text-fg-3 text-[0.65rem] tracking-[0.1em] text-center px-2">
						{isUploading ? 'UPLOADING...' : 'CLICK TO SELECT'}
					</span>
				)}
			</button>
			<HiddenFileInput ref={inputRef} accept="image/*" onPick={([file]) => onUpload(file)} />
		</div>
	);
}

/**
 * One file that can be uploaded and deleted. `onUpload` and `onDelete` may
 * return a promise, and the buttons wait for it. With a `deleteQuestion` the
 * user is asked before the file is deleted.
 */
export function FileUploadField({ label, hint = null, accept, filename, uploadLabel, canReplace = false, deleteQuestion = null, onUpload, onDelete }: FileUploadFieldProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [pending, setPending] = useState<'upload' | 'delete' | null>(null);
	const [isConfirming, setIsConfirming] = useState(false);

	const run = async (name: 'upload' | 'delete', action: () => unknown) => {
		setPending(name);
		try {
			await action();
		} finally {
			setPending(null);
		}
	};
	const deleteFile = () => {
		setIsConfirming(false);
		void run('delete', onDelete);
	};

	return (
		<div className="space-y-1.5">
			<p className={LABEL}>{label} {hint && <span className="text-fg-3 normal-case">({hint})</span>}</p>
			<div className="flex items-center gap-2">
				{filename && <span className="text-accent text-xs truncate flex-1">{filename}</span>}
				{(!filename || canReplace) && (
					<button type="button" onClick={() => inputRef.current?.click()} disabled={pending !== null} className={`${BUTTON} border-line-1 text-fg-3 hover:border-fg-3`}>
						{pending === 'upload' ? 'UPLOADING...' : filename ? 'REPLACE' : uploadLabel}
					</button>
				)}
				{filename && (
					<button type="button" onClick={() => (deleteQuestion ? setIsConfirming(true) : deleteFile())} disabled={pending !== null} className={`${BUTTON} border-danger text-danger hover:bg-danger/10`}>
						{pending === 'delete' ? 'DELETING...' : 'DELETE'}
					</button>
				)}
			</div>
			<HiddenFileInput ref={inputRef} accept={accept} onPick={([file]) => void run('upload', () => onUpload(file))} />

			{isConfirming && <DeleteConfirmation title="Delete file" message={deleteQuestion} onConfirm={deleteFile} onCancel={() => setIsConfirming(false)} />}
		</div>
	);
}
