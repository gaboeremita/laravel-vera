import { useRef } from 'react';
import { Paperclip } from 'lucide-react';
import IconButton from '../common/IconButton.jsx';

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
			<IconButton label="Attach an image" onClick={() => inputRef.current.click()} disabled={disabled}>
				<Paperclip size={16} />
			</IconButton>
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
