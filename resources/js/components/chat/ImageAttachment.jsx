import { useRef } from 'react';

/** Picks a picture from the user's files and hands it over as a data URL. */
export function AttachImageButton({ onAttach, disabled = false }) {
	const inputRef = useRef(null);

	const handleSelect = (event) => {
		const [file] = event.target.files;
		event.target.value = '';
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => onAttach(reader.result);
		reader.readAsDataURL(file);
	};

	return (
		<>
			<input ref={inputRef} type="file" accept="image/*" onChange={handleSelect} className="hidden" />
			<button type="button" onClick={() => inputRef.current.click()} disabled={disabled} title="Attach an image" className="text-fg-3 hover:text-accent transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-default">
				📎
			</button>
		</>
	);
}

/** The picture that goes with the next message. */
export function AttachedImage({ image, onRemove, className = '' }) {
	return (
		<div className={`flex items-center gap-2 border-t border-line-1 py-2 ${className}`}>
			<img src={image} alt="Pending upload" className="h-16 w-16 object-cover rounded border border-line-1" />
			<button type="button" onClick={onRemove} aria-label="Remove the image" className="text-danger text-xs cursor-pointer">✕</button>
		</div>
	);
}
