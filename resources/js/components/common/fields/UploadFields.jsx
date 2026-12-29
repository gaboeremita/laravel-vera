import { useRef, useState } from 'react';
import { DeleteConfirmation } from '../ConfirmationModal.jsx';

const LABEL = 'text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block';
const BUTTON = 'text-[0.65rem] tracking-[0.1em] px-3 py-1 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';

/** A hidden file input, which gives the chosen files as a list and forgets them, so the same ones can be picked again. */
export function HiddenFileInput({ ref, accept, multiple = false, onPick }) {
	const handleChange = (event) => {
		const files = [...event.target.files];
		event.target.value = '';
		if (files.length > 0) onPick(files);
	};

	return <input ref={ref} type="file" accept={accept} multiple={multiple} onChange={handleChange} className="hidden" />;
}

/** A picture the user changes by clicking on it. */
export function ImageUploadField({ label, hint = null, isRequired = false, previewUrl, isUploading = false, onUpload }) {
	const inputRef = useRef(null);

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
export function FileUploadField({ label, hint = null, accept, filename, uploadLabel, canReplace = false, deleteQuestion = null, onUpload, onDelete }) {
	const inputRef = useRef(null);
	const [pending, setPending] = useState(null);
	const [isConfirming, setIsConfirming] = useState(false);

	const run = async (name, action) => {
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
