import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { EmotionInForm, EmotionLibrary } from '../../hooks/useAssistantEmotions.ts';
import { DeleteConfirmation } from '../common/ConfirmationModal.tsx';
import { ImageUploadField } from '../common/fields/UploadFields.tsx';
import { FIELD_INPUT } from '../../utils/formFieldStyles.ts';
import { previewUrlOf } from '../../utils/imagePreview.ts';

interface EmotionCardProps {
	emotion: EmotionInForm;
	onReplaceImage: EmotionLibrary['replaceImage'];
	onDelete: () => void;
}

interface NewEmotionFormProps {
	onAdd: (name: string, image: File) => ReturnType<EmotionLibrary['add']>;
	onClose: () => void;
}

interface EmotionGridProps extends Pick<NewEmotionFormProps, 'onAdd'>, Pick<EmotionCardProps, 'onReplaceImage'> {
	label: string;
	emotions: EmotionInForm[];
	onDelete: EmotionLibrary['remove'];
}

function EmotionCard({ emotion, onReplaceImage, onDelete }: EmotionCardProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const replaceImage = (event: ChangeEvent<HTMLInputElement>) => {
		const image = event.target.files?.[0];
		event.target.value = '';
		if (image) void onReplaceImage(emotion, image);
	};

	return (
		<div className="border border-line-1 bg-bg-1 overflow-hidden group">
			<button type="button" aria-label={`Replace the image of ${emotion.name}`} className="block w-full aspect-square overflow-hidden cursor-pointer relative" onClick={() => inputRef.current?.click()}>
				<img src={emotion.image_url ?? undefined} alt={emotion.name} className="w-full h-full object-cover object-top" />
				<span className="absolute inset-0 bg-bg-0/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-fg-1 text-[0.65rem] tracking-[0.1em]">REPLACE</span>
			</button>
			<input ref={inputRef} type="file" accept="image/*" onChange={replaceImage} className="hidden" />

			<div className="p-2 flex items-center justify-between">
				<span className="text-accent text-[0.7rem] tracking-[0.05em] truncate">{emotion.name}</span>
				<button type="button" onClick={onDelete} aria-label={`Delete ${emotion.name}`} className="text-danger text-[0.65rem] cursor-pointer shrink-0 ml-2">✕</button>
			</div>
		</div>
	);
}

function NewEmotionForm({ onAdd, onClose }: NewEmotionFormProps) {
	const [name, setName] = useState('');
	const [image, setImage] = useState<{ file: File; previewUrl: string } | null>(null);
	const [isAdding, setIsAdding] = useState(false);
	const canAdd = name.trim() !== '' && image !== null && !isAdding;

	const add = async () => {
		if (!image) return;
		setIsAdding(true);
		const added = await onAdd(name.trim(), image.file);
		setIsAdding(false);
		if (added) onClose();
	};

	return (
		<div className="border border-line-1 bg-bg-1 p-3 space-y-2 col-span-2">
			<ImageUploadField label="Image" previewUrl={image?.previewUrl} onUpload={(file) => setImage({ file, previewUrl: previewUrlOf(file) })} />
			<input type="text" value={name} onChange={(event) => setName(event.target.value)} aria-label="Name" className={FIELD_INPUT} placeholder="e.g. annoyed" autoFocus />
			<div className="flex justify-end gap-2">
				<button type="button" onClick={onClose} className="px-3 py-1 text-[0.65rem] tracking-[0.1em] border border-line-1 text-fg-3 cursor-pointer hover:text-fg-1 transition-colors">CANCEL</button>
				<button type="button" onClick={() => void add()} disabled={!canAdd} className={`px-3 py-1 text-[0.65rem] tracking-[0.1em] transition-colors ${canAdd ? 'button-success cursor-pointer' : 'bg-bg-3 text-fg-3 cursor-default'}`}>
					ADD
				</button>
			</div>
		</div>
	);
}

function EmotionGrid({ label, emotions, onAdd, onReplaceImage, onDelete }: EmotionGridProps) {
	const [isAdding, setIsAdding] = useState(false);
	const [emotionToDelete, setEmotionToDelete] = useState<EmotionInForm | null>(null);

	const deleteEmotion = (emotion: EmotionInForm) => {
		void onDelete(emotion);
		setEmotionToDelete(null);
	};

	return (
		<div className="space-y-3">
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">{label} ({emotions.length})</p>

			<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
				{emotions.map((emotion) => <EmotionCard key={emotion.id} emotion={emotion} onReplaceImage={onReplaceImage} onDelete={() => setEmotionToDelete(emotion)} />)}
				{isAdding ? (
					<NewEmotionForm onAdd={onAdd} onClose={() => setIsAdding(false)} />
				) : (
					<button
						type="button"
						onClick={() => setIsAdding(true)}
						className="aspect-square border border-dashed border-line-1 flex items-center justify-center text-success text-[0.7rem] tracking-[0.1em] cursor-pointer hover:border-success/50 hover:bg-bg-1 transition-colors"
					>
						+ ADD
					</button>
				)}
			</div>

			{emotionToDelete && <DeleteConfirmation title="Delete emotion" message={`Delete emotion "${emotionToDelete.name}"?`} onConfirm={() => deleteEmotion(emotionToDelete)} onCancel={() => setEmotionToDelete(null)} />}
		</div>
	);
}

/**
 * The images an assistant shows: the default one, which can be replaced but
 * not deleted, the other emotions, and the restricted ones. `library` is what
 * useSavedEmotions or useStagedEmotions returns.
 */
export default function EmotionSections({ library }: { library: EmotionLibrary }) {
	const { emotions, add, replaceImage, remove } = library;
	const defaultEmotion = emotions.find(({ name }) => name === 'default');
	const others = emotions.filter((emotion) => emotion !== defaultEmotion);

	return (
		<>
			<ImageUploadField
				label="Default Image"
				isRequired
				previewUrl={defaultEmotion?.image_url}
				onUpload={(image) => void (defaultEmotion ? replaceImage(defaultEmotion, image) : add('default', image))}
			/>
			<EmotionGrid label="Emotions" emotions={others.filter(({ restricted }) => !restricted)} onAdd={(name, image) => add(name, image)} onReplaceImage={replaceImage} onDelete={remove} />
			<EmotionGrid label="Restricted Emotions" emotions={others.filter(({ restricted }) => restricted)} onAdd={(name, image) => add(name, image, true)} onReplaceImage={replaceImage} onDelete={remove} />
		</>
	);
}
