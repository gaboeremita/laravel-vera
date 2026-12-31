import { useState } from 'react';
import { useAddEmotionMutation, useDeleteEmotionMutation, useReplaceEmotionImageMutation } from '../store/emotions.ts';
import type { Assistant } from '../types/assistants.ts';
import { previewUrlOf } from '../utils/imagePreview.ts';

/** An emotion as the form shows it, whether it is saved or not. */
export interface EmotionInForm {
	id: number | string;
	name: string;
	restricted: boolean;
	image_url: string | null;
}

/** The emotions of an assistant and the changes to them, for one that is saved and for one that is being created. */
export interface EmotionLibrary {
	emotions: EmotionInForm[];
	add: (name: string, image: File, restricted?: boolean) => EmotionInForm | null | Promise<EmotionInForm | null>;
	replaceImage: (emotion: EmotionInForm, image: File) => unknown;
	remove: (emotion: EmotionInForm) => unknown;
}

interface StagedEmotions extends EmotionLibrary {
	appendTo: (formData: FormData) => void;
	hasDefault: boolean;
}

interface StagedEmotion extends EmotionInForm {
	image: File;
}

const isDefault = ({ name }: EmotionInForm) => name === 'default';

/** A saved assistant's emotion images. Each change is saved to the server at once. */
export function useSavedEmotions({ id: assistantId, emotions, restricted_emotions: restrictedEmotions }: Pick<Assistant, 'id' | 'emotions' | 'restricted_emotions'>): EmotionLibrary {
	const [addEmotion] = useAddEmotionMutation();
	const [replaceEmotionImage] = useReplaceEmotionImageMutation();
	const [deleteEmotion] = useDeleteEmotionMutation();

	return {
		emotions: [
			...emotions.map((emotion) => ({ ...emotion, restricted: false })),
			...restrictedEmotions.map((emotion) => ({ ...emotion, restricted: true })),
		],
		add: async (name, image, restricted = false) => {
			const { data: added } = await addEmotion({ assistantId, name, image, restricted });
			return added ? { ...added, restricted } : null;
		},
		replaceImage: ({ id }, image) => replaceEmotionImage({ assistantId, emotionId: id, image }),
		remove: ({ id }) => deleteEmotion({ assistantId, emotionId: id }),
	};
}

/** The emotion images chosen for an assistant that is not created yet, which `appendTo` sends along with it. */
export function useStagedEmotions(): StagedEmotions {
	const [emotions, setEmotions] = useState<StagedEmotion[]>([]);

	const releaseImage = ({ image_url: url }: EmotionInForm) => {
		if (url) URL.revokeObjectURL(url);
	};

	const add = (name: string, image: File, restricted = false) => {
		const added: StagedEmotion = { id: crypto.randomUUID(), name, restricted, image, image_url: previewUrlOf(image) };
		setEmotions((current) => [...current, added]);
		return added;
	};

	const replaceImage = (emotion: EmotionInForm, image: File) => {
		releaseImage(emotion);
		setEmotions((current) => current.map((entry) => (entry.id === emotion.id ? { ...entry, image, image_url: previewUrlOf(image) } : entry)));
	};

	const remove = (emotion: EmotionInForm) => {
		releaseImage(emotion);
		setEmotions((current) => current.filter(({ id }) => id !== emotion.id));
	};

	const appendTo = (formData: FormData) => {
		const append = (field: string, chosen: StagedEmotion[]) => chosen.forEach(({ name, image }, index) => {
			formData.append(`${field}[${index}][name]`, name);
			formData.append(`${field}[${index}][image]`, image);
		});
		append('emotions', emotions.filter(({ restricted }) => !restricted));
		append('restricted_emotions', emotions.filter(({ restricted }) => restricted));
	};

	return { emotions, add, replaceImage, remove, appendTo, hasDefault: emotions.some(isDefault) };
}
