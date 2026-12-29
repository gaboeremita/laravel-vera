import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson, toFormData } from '../utils/api.js';
import { previewUrlOf } from '../utils/imagePreview.js';
import { reportChange } from '../utils/reportChange.js';

const isDefault = ({ name }) => name === 'default';

const withChanges = (emotions, changed, changes) => emotions.map((emotion) => (emotion.id === changed.id ? { ...emotion, ...changes } : emotion));

/** A saved assistant's emotion images. Each change is saved to the server at once. */
export function useSavedEmotions(assistant, addToast) {
	const [emotions, setEmotions] = useState(() => [
		...assistant.emotions.map((emotion) => ({ ...emotion, restricted: false })),
		...assistant.restricted_emotions.map((emotion) => ({ ...emotion, restricted: true })),
	]);
	const urlOf = (emotion, action) => route(`assistants.emotions.${action}`, { assistant: assistant.id, emotion: emotion.id });

	const add = (name, image, restricted = false) => reportChange(addToast, { success: restricted ? 'Restricted emotion added' : 'Emotion added', failure: 'Failed to add emotion' }, async () => {
		const body = toFormData({ name, image, restricted: restricted ? '1' : null });
		const added = await readJson(await api.postForm(route('assistants.emotions.store', { assistant: assistant.id }), body));
		setEmotions((current) => [...current, { ...added, restricted }]);
		return added;
	});

	const replaceImage = (emotion, image) => reportChange(addToast, { success: 'Image updated', failure: 'Failed to update emotion' }, async () => {
		const saved = await readJson(await api.postForm(urlOf(emotion, 'update'), toFormData({ image })));
		setEmotions((current) => withChanges(current, emotion, saved));
	});

	const remove = (emotion) => reportChange(addToast, { success: 'Emotion deleted', failure: 'Failed to delete emotion' }, async () => {
		await ensureOk(await api.delete(urlOf(emotion, 'destroy')));
		setEmotions((current) => current.filter(({ id }) => id !== emotion.id));
	});

	return { emotions, add, replaceImage, remove };
}

/** The emotion images chosen for an assistant that is not created yet, which `appendTo` sends along with it. */
export function useStagedEmotions() {
	const [emotions, setEmotions] = useState([]);

	const add = (name, image, restricted = false) => {
		const added = { id: crypto.randomUUID(), name, restricted, image, image_url: previewUrlOf(image) };
		setEmotions((current) => [...current, added]);
		return added;
	};

	const replaceImage = (emotion, image) => {
		URL.revokeObjectURL(emotion.image_url);
		setEmotions((current) => withChanges(current, emotion, { image, image_url: previewUrlOf(image) }));
	};

	const remove = (emotion) => {
		URL.revokeObjectURL(emotion.image_url);
		setEmotions((current) => current.filter(({ id }) => id !== emotion.id));
	};

	const appendTo = (formData) => {
		const append = (field, chosen) => chosen.forEach(({ name, image }, index) => {
			formData.append(`${field}[${index}][name]`, name);
			formData.append(`${field}[${index}][image]`, image);
		});
		append('emotions', emotions.filter(({ restricted }) => !restricted));
		append('restricted_emotions', emotions.filter(({ restricted }) => restricted));
	};

	return { emotions, add, replaceImage, remove, appendTo, hasDefault: emotions.some(isDefault) };
}
