import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import { Paperclip } from 'lucide-react';
import IconButton from '../common/IconButton.tsx';

/** Picks a picture from the user's files and hands it over as a data URL. */
export function AttachImageButton({ onAttach, disabled = false }: { onAttach: (image: string) => void; disabled?: boolean }) {
	const inputRef = useRef<HTMLInputElement>(null);

	const handleSelect = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = '';
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === 'string') onAttach(reader.result);
		};
		reader.readAsDataURL(file);
	};

	return (
		<>
			<input ref={inputRef} type="file" accept="image/*" onChange={handleSelect} className="hidden" />
			<IconButton label="Attach an image" onClick={() => inputRef.current?.click()} disabled={disabled}>
				<Paperclip size={16} />
			</IconButton>
		</>
	);
}

/** The picture that goes with the next message. */
export function AttachedImage({ image, onRemove, className = '' }: { image: string; onRemove: () => void; className?: string }) {
	return (
		<div className={`flex items-center gap-2 border-t border-line-1 py-2 ${className}`}>
			<img src={image} alt="Pending upload" className="h-16 w-16 object-cover rounded border border-line-1" />
			<button type="button" onClick={onRemove} aria-label="Remove the image" className="text-danger text-xs cursor-pointer">✕</button>
		</div>
	);
}
