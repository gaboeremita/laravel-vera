import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson, toFormData } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';

const NO_ANIMATION = { animation_url: null, animation_original_name: null };

const isDefault = ({ name }) => name === 'default';

const withPose = (poses, saved) => (poses.some(({ id }) => id === saved.id)
	? poses.map((pose) => (pose.id === saved.id ? { ...pose, ...saved } : pose))
	: [...poses, saved]);

/**
 * A saved assistant's poses. Each change is saved to the server at once. The
 * default pose of a posture has routes of its own, which create it when the
 * assistant has none yet.
 */
export function useSavedPoses(assistant, addToast) {
	const [poses, setPoses] = useState(assistant.poses);
	const urlFor = (action, parameters = {}) => route(`assistants.poses.${action}`, { assistant: assistant.id, ...parameters });
	const keep = (saved) => setPoses((current) => withPose(current, saved));

	const uploadAnimation = (pose, animation) => reportChange(addToast, { success: 'Pose animation uploaded', failure: 'Failed to upload pose animation' }, async () => {
		const response = isDefault(pose)
			? await api.postForm(urlFor('default.animation.store'), toFormData({ animation, posture: pose.posture }))
			: await api.postForm(urlFor('animation.store', { pose: pose.id }), toFormData({ animation }));
		keep({ ...pose, ...await readJson(response) });
	});

	const add = async ({ name, posture, blendshapes, file = null, restricted = false, hold = false }) => {
		const added = await reportChange(addToast, { success: restricted ? 'Restricted pose added' : 'Pose added', failure: 'Failed to add pose' }, async () => {
			const pose = await readJson(await api.post(urlFor('store'), { name, posture, restricted, hold, vrm_blendshapes: blendshapes }));
			keep(pose);
			return pose;
		});
		if (added && file) await uploadAnimation(added, file);
		return added;
	};

	const update = (pose, { blendshapes, name = pose.name, posture = pose.posture, hold = pose.hold }) => reportChange(addToast, { success: 'Pose saved', failure: 'Failed to save pose' }, async () => {
		const response = isDefault(pose)
			? await api.post(urlFor('default.update'), { posture, vrm_blendshapes: blendshapes })
			: await api.post(urlFor('update', { pose: pose.id }), { name, posture, hold, vrm_blendshapes: blendshapes });
		const saved = await readJson(response);
		keep(saved);
		return saved;
	});

	const remove = (pose) => reportChange(addToast, { success: 'Pose deleted', failure: 'Failed to delete pose' }, async () => {
		await ensureOk(await api.delete(urlFor('destroy', { pose: pose.id })));
		setPoses((current) => current.filter(({ id }) => id !== pose.id));
	});

	const deleteAnimation = (pose) => reportChange(addToast, { success: 'Pose animation deleted', failure: 'Failed to delete pose animation' }, async () => {
		await ensureOk(await api.delete(isDefault(pose) ? urlFor('default.animation.destroy', { posture: pose.posture }) : urlFor('animation.destroy', { pose: pose.id })));
		keep({ ...pose, ...NO_ANIMATION });
	});

	/** Reads the poses again, after a new model file brought its own. */
	const reload = () => reportChange(addToast, { failure: 'Failed to load the poses' }, async () => {
		setPoses((await readJson(await api.get(route('assistants.show', { assistant: assistant.id })))).poses);
	});

	return { poses, add, update, remove, uploadAnimation, deleteAnimation, reload };
}

/** The poses made for an assistant that is not created yet, which `appendTo` sends along with it. */
export function useStagedPoses(addToast) {
	const [poses, setPoses] = useState([]);

	/** Keeps a pose unless another one of its posture has the name already. Returns it, or null. */
	const keep = (pose) => {
		if (poses.some(({ id, name, posture }) => id !== pose.id && name === pose.name && posture === pose.posture)) {
			addToast(`A ${pose.posture} pose named "${pose.name}" already exists`, 'error');
			return null;
		}
		const kept = { ...pose, id: pose.id ?? crypto.randomUUID() };
		setPoses((current) => withPose(current, kept));
		return kept;
	};

	const animationOf = (file) => (file ? { file, animation_url: URL.createObjectURL(file), animation_original_name: file.name } : { file: null, ...NO_ANIMATION });

	const releaseAnimation = (pose) => {
		if (pose.animation_url) URL.revokeObjectURL(pose.animation_url);
	};

	const add = ({ name, posture, blendshapes, file = null, restricted = false, hold = false }) => keep({ name, posture, restricted, hold, vrm_blendshapes: blendshapes, ...animationOf(file) });

	const update = (pose, { blendshapes, ...changes }) => keep({ ...pose, ...changes, vrm_blendshapes: blendshapes });

	const remove = (pose) => {
		releaseAnimation(pose);
		setPoses((current) => current.filter(({ id }) => id !== pose.id));
	};

	const uploadAnimation = (pose, file) => {
		releaseAnimation(pose);
		keep({ ...pose, ...animationOf(file) });
	};

	const deleteAnimation = (pose) => {
		releaseAnimation(pose);
		keep({ ...pose, ...animationOf(null) });
	};

	const appendTo = (formData) => poses.forEach((pose, index) => {
		const append = (field, value) => formData.append(`poses[${index}]${field}`, value);
		append('[name]', pose.name);
		append('[posture]', pose.posture);
		append('[restricted]', pose.restricted ? '1' : '0');
		append('[hold]', pose.hold ? '1' : '0');
		(pose.vrm_blendshapes ?? []).forEach(({ expression, weight }, row) => {
			append(`[vrm_blendshapes][${row}][expression]`, expression);
			append(`[vrm_blendshapes][${row}][weight]`, weight);
		});
		if (pose.file) append('[animation]', pose.file);
	});

	return { poses, add, update, remove, uploadAnimation, deleteAnimation, appendTo };
}
