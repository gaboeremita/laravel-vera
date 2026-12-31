import { useRef } from 'react';
import { FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import { HiddenFileInput } from '../common/fields/UploadFields.tsx';

interface LogoFieldProps {
	name: string;
	background: 'light' | 'dark';
	previewUrl: string | null | undefined;
	onChange: (file: File | null) => void;
}

const LOGO_FILES = '.svg,.png,.jpg,.jpeg,.webp';
const BACKGROUNDS = { light: 'bg-white', dark: 'bg-neutral-900' };

/** One logo, shown whole on the background it is for, light or dark. `onChange` gets the new file, or null when it is removed. */
export default function LogoField({ name, background, previewUrl, onChange }: LogoFieldProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const fullName = `${name} for ${background} backgrounds`;

	return (
		<div>
			<div className="flex items-baseline justify-between gap-2">
				<span className={FIELD_LABEL}>{background} background</span>
				{previewUrl && (
					<button type="button" onClick={() => onChange(null)} aria-label={`Remove ${fullName}`} className="text-fg-3 text-[0.65rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">
						REMOVE
					</button>
				)}
			</div>
			<button
				type="button"
				onClick={() => inputRef.current?.click()}
				aria-label={`${previewUrl ? 'Replace' : 'Choose'} ${fullName}`}
				className={`flex h-28 w-full items-center justify-center border border-line-1 p-5 cursor-pointer hover:border-accent transition-colors ${previewUrl ? BACKGROUNDS[background] : 'border-dashed'}`}
			>
				{previewUrl ? (
					<img src={previewUrl} alt={fullName} className="h-full w-full object-contain" />
				) : (
					<span className="text-fg-3 text-[0.65rem] tracking-[0.1em]">CLICK TO SELECT</span>
				)}
			</button>
			<HiddenFileInput ref={inputRef} accept={LOGO_FILES} onPick={([file]) => onChange(file)} />
		</div>
	);
}
