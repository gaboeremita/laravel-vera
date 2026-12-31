import { useState } from 'react';
import { route } from 'ziggy-js';
import type { Assistant, SavedEmotion } from '../types/assistants.ts';
import { api, ensureOk, readJson, toFormData } from '../utils/api.ts';
import { previewUrlOf } from '../utils/imagePreview.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { AddToast } from './useToast.ts';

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

interface EditedEmotion extends SavedEmotion {
	restricted: boolean;
}

interface StagedEmotion extends EmotionInForm {
	image: File;
}

const isDefault = ({ name }: EmotionInForm) => name === 'default';

const withChanges = <Emotion extends EmotionInForm>(emotions: Emotion[], changed: EmotionInForm, changes: Partial<Emotion>) => emotions.map((emotion) => (emotion.id === changed.id ? { ...emotion, ...changes } : emotion));

/** A saved assistant's emotion images. Each change is saved to the server at once. */
export function useSavedEmotions(assistant: Pick<Assistant, 'id' | 'emotions' | 'restricted_emotions'>, addToast: AddToast): EmotionLibrary {
	const [emotions, setEmotions] = useState<EditedEmotion[]>(() => [
		...assistant.emotions.map((emotion) => ({ ...emotion, restricted: false })),
		...assistant.restricted_emotions.map((emotion) => ({ ...emotion, restricted: true })),
	]);
	const urlOf = (emotion: EmotionInForm, action: 'update' | 'destroy') => route(`assistants.emotions.${action}`, { assistant: assistant.id, emotion: emotion.id });

	const add = (name: string, image: File, restricted = false) => reportChange(addToast, { success: restricted ? 'Restricted emotion added' : 'Emotion added', failure: 'Failed to add emotion' }, async () => {
		const body = toFormData({ name, image, restricted: restricted ? '1' : null });
		const added = await readJson<SavedEmotion>(await api.postForm(route('assistants.emotions.store', { assistant: assistant.id }), body));
		setEmotions((current) => [...current, { ...added, restricted }]);
		return { ...added, restricted };
	});

	const replaceImage = (emotion: EmotionInForm, image: File) => reportChange(addToast, { success: 'Image updated', failure: 'Failed to update emotion' }, async () => {
		const saved = await readJson<SavedEmotion>(await api.postForm(urlOf(emotion, 'update'), toFormData({ image })));
		setEmotions((current) => withChanges(current, emotion, saved));
	});

	const remove = (emotion: EmotionInForm) => reportChange(addToast, { success: 'Emotion deleted', failure: 'Failed to delete emotion' }, async () => {
		await ensureOk(await api.delete(urlOf(emotion, 'destroy')));
		setEmotions((current) => current.filter(({ id }) => id !== emotion.id));
	});

	return { emotions, add, replaceImage, remove };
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
		setEmotions((current) => withChanges(current, emotion, { image, image_url: previewUrlOf(image) }));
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
