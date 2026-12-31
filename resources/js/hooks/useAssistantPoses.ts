import { useState } from 'react';
import { route } from 'ziggy-js';
import type { Assistant, ExpressionWeight, Posture, SavedPose } from '../types/assistants.ts';
import { api, ensureOk, readJson, toFormData } from '../utils/api.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { AddToast } from './useToast.ts';

/** A pose as the form shows it, whether it is saved or not. A default pose that nothing was set for has only its name and posture. */
export interface PoseInForm extends Partial<Omit<SavedPose, 'id'>> {
	id?: number | string;
	name: string;
	posture: Posture;
	file?: File | null;
}

export interface NewPose {
	name: string;
	posture: Posture;
	blendshapes: ExpressionWeight[];
	file?: File | null;
	restricted?: boolean;
	hold?: boolean;
}

export interface PoseChanges {
	blendshapes: ExpressionWeight[];
	name?: string;
	posture?: Posture;
	hold?: boolean;
}

/** The poses of an assistant and the changes to them, for one that is saved and for one that is being created. */
export interface PoseLibrary {
	poses: PoseInForm[];
	add: (pose: NewPose) => PoseInForm | null | Promise<PoseInForm | null>;
	update: (pose: PoseInForm, changes: PoseChanges) => PoseInForm | null | Promise<PoseInForm | null>;
	remove: (pose: PoseInForm) => unknown;
	uploadAnimation: (pose: PoseInForm, animation: File) => unknown;
	deleteAnimation: (pose: PoseInForm) => unknown;
}

interface SavedPoses extends PoseLibrary {
	reload: () => Promise<void | null>;
}

interface StagedPoses extends PoseLibrary {
	appendTo: (formData: FormData) => void;
}

interface StagedPose extends Omit<SavedPose, 'id'> {
	id: number | string;
	file: File | null;
}

const NO_ANIMATION = { animation_url: null, animation_original_name: null };
const EMPTY_POSE = { restricted: false, hold: false, vrm_blendshapes: null, file: null, ...NO_ANIMATION };

const isDefault = ({ name }: PoseInForm) => name === 'default';

const withPose = <Pose extends PoseInForm>(poses: Pose[], saved: Pose) => (poses.some(({ id }) => id === saved.id)
	? poses.map((pose) => (pose.id === saved.id ? { ...pose, ...saved } : pose))
	: [...poses, saved]);

/**
 * A saved assistant's poses. Each change is saved to the server at once. The
 * default pose of a posture has routes of its own, which create it when the
 * assistant has none yet.
 */
export function useSavedPoses(assistant: Pick<Assistant, 'id' | 'poses'>, addToast: AddToast): SavedPoses {
	const [poses, setPoses] = useState(assistant.poses);
	const ofAssistant = { assistant: assistant.id };
	const keep = (saved: SavedPose) => setPoses((current) => withPose(current, saved));

	const uploadAnimation = (pose: PoseInForm, animation: File) => reportChange(addToast, { success: 'Pose animation uploaded', failure: 'Failed to upload pose animation' }, async () => {
		const response = isDefault(pose) || pose.id === undefined
			? await api.postForm(route('assistants.poses.default.animation.store', ofAssistant), toFormData({ animation, posture: pose.posture }))
			: await api.postForm(route('assistants.poses.animation.store', { ...ofAssistant, pose: pose.id }), toFormData({ animation }));
		keep({ ...pose, ...await readJson<SavedPose>(response) });
	});

	const add = async ({ name, posture, blendshapes, file = null, restricted = false, hold = false }: NewPose) => {
		const added = await reportChange(addToast, { success: restricted ? 'Restricted pose added' : 'Pose added', failure: 'Failed to add pose' }, async () => {
			const pose = await readJson<SavedPose>(await api.post(route('assistants.poses.store', ofAssistant), { name, posture, restricted, hold, vrm_blendshapes: blendshapes }));
			keep(pose);
			return pose;
		});
		if (added && file) await uploadAnimation(added, file);
		return added;
	};

	const update = (pose: PoseInForm, { blendshapes, name = pose.name, posture = pose.posture, hold = pose.hold }: PoseChanges) => reportChange(addToast, { success: 'Pose saved', failure: 'Failed to save pose' }, async () => {
		const response = isDefault(pose) || pose.id === undefined
			? await api.post(route('assistants.poses.default.update', ofAssistant), { posture, vrm_blendshapes: blendshapes })
			: await api.post(route('assistants.poses.update', { ...ofAssistant, pose: pose.id }), { name, posture, hold, vrm_blendshapes: blendshapes });
		const saved = await readJson<SavedPose>(response);
		keep(saved);
		return saved;
	});

	const remove = (pose: PoseInForm) => reportChange(addToast, { success: 'Pose deleted', failure: 'Failed to delete pose' }, async () => {
		if (pose.id === undefined) return;
		await ensureOk(await api.delete(route('assistants.poses.destroy', { ...ofAssistant, pose: pose.id })));
		setPoses((current) => current.filter(({ id }) => id !== pose.id));
	});

	const deleteAnimation = (pose: PoseInForm) => reportChange(addToast, { success: 'Pose animation deleted', failure: 'Failed to delete pose animation' }, async () => {
		await ensureOk(await api.delete(isDefault(pose) || pose.id === undefined
			? route('assistants.poses.default.animation.destroy', { ...ofAssistant, posture: pose.posture })
			: route('assistants.poses.animation.destroy', { ...ofAssistant, pose: pose.id })));
		setPoses((current) => current.map((item) => (item.id === pose.id ? { ...item, ...NO_ANIMATION } : item)));
	});

	/** Reads the poses again, after a new model file brought its own. */
	const reload = () => reportChange(addToast, { failure: 'Failed to load the poses' }, async () => {
		setPoses((await readJson<Assistant>(await api.get(route('assistants.show', { assistant: assistant.id })))).poses);
	});

	return { poses, add, update, remove, uploadAnimation, deleteAnimation, reload };
}

/** The poses made for an assistant that is not created yet, which `appendTo` sends along with it. */
export function useStagedPoses(addToast: AddToast): StagedPoses {
	const [poses, setPoses] = useState<StagedPose[]>([]);

	/** Keeps a pose unless another one of its posture has the name already. Returns it, or null. */
	const keep = (pose: PoseInForm) => {
		if (poses.some(({ id, name, posture }) => id !== pose.id && name === pose.name && posture === pose.posture)) {
			addToast(`A ${pose.posture} pose named "${pose.name}" already exists`, 'error');
			return null;
		}
		const kept: StagedPose = { ...EMPTY_POSE, ...pose, id: pose.id ?? crypto.randomUUID() };
		setPoses((current) => withPose(current, kept));
		return kept;
	};

	const animationOf = (file: File | null) => (file ? { file, animation_url: URL.createObjectURL(file), animation_original_name: file.name } : { file: null, ...NO_ANIMATION });

	const releaseAnimation = (pose: PoseInForm) => {
		if (pose.animation_url) URL.revokeObjectURL(pose.animation_url);
	};

	const add = ({ name, posture, blendshapes, file = null, restricted = false, hold = false }: NewPose) => keep({ name, posture, restricted, hold, vrm_blendshapes: blendshapes, ...animationOf(file) });

	const update = (pose: PoseInForm, { blendshapes, ...changes }: PoseChanges) => keep({ ...pose, ...changes, vrm_blendshapes: blendshapes });

	const remove = (pose: PoseInForm) => {
		releaseAnimation(pose);
		setPoses((current) => current.filter(({ id }) => id !== pose.id));
	};

	const uploadAnimation = (pose: PoseInForm, file: File) => {
		releaseAnimation(pose);
		keep({ ...pose, ...animationOf(file) });
	};

	const deleteAnimation = (pose: PoseInForm) => {
		releaseAnimation(pose);
		keep({ ...pose, ...animationOf(null) });
	};

	const appendTo = (formData: FormData) => poses.forEach((pose, index) => {
		const append = (field: string, value: string | Blob) => formData.append(`poses[${index}]${field}`, value);
		append('[name]', pose.name);
		append('[posture]', pose.posture);
		append('[restricted]', pose.restricted ? '1' : '0');
		append('[hold]', pose.hold ? '1' : '0');
		(pose.vrm_blendshapes ?? []).forEach(({ expression, weight }, row) => {
			append(`[vrm_blendshapes][${row}][expression]`, expression);
			append(`[vrm_blendshapes][${row}][weight]`, String(weight));
		});
		if (pose.file) append('[animation]', pose.file);
	});

	return { poses, add, update, remove, uploadAnimation, deleteAnimation, appendTo };
}
