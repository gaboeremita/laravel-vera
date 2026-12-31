import { useState } from 'react';
import type { Assistant, ExpressionWeight, Posture, SavedPose } from '../types/assistants.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { useAddPoseMutation, useDeletePoseAnimationMutation, useDeletePoseMutation, useUpdatePoseMutation, useUploadPoseAnimationMutation } from '../store/poses.ts';
import { toastShown } from '../store/toasts.ts';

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

interface StagedPoses extends PoseLibrary {
	appendTo: (formData: FormData) => void;
}

interface StagedPose extends Omit<SavedPose, 'id'> {
	id: number | string;
	file: File | null;
}

const NO_ANIMATION = { animation_url: null, animation_original_name: null };
const EMPTY_POSE = { restricted: false, hold: false, vrm_blendshapes: null, file: null, ...NO_ANIMATION };

const withPose = <Pose extends PoseInForm>(poses: Pose[], saved: Pose) => (poses.some(({ id }) => id === saved.id)
	? poses.map((pose) => (pose.id === saved.id ? { ...pose, ...saved } : pose))
	: [...poses, saved]);

/** A saved assistant's poses. Each change is saved to the server at once. */
export function useSavedPoses({ id: assistantId, poses }: Pick<Assistant, 'id' | 'poses'>): PoseLibrary {
	const [addPose] = useAddPoseMutation();
	const [updatePose] = useUpdatePoseMutation();
	const [deletePose] = useDeletePoseMutation();
	const [uploadPoseAnimation] = useUploadPoseAnimationMutation();
	const [deletePoseAnimation] = useDeletePoseAnimationMutation();

	const uploadAnimation = (pose: PoseInForm, animation: File) => uploadPoseAnimation({ assistantId, pose, animation });

	return {
		poses,
		add: async ({ name, posture, blendshapes, file = null, restricted = false, hold = false }) => {
			const { data: added } = await addPose({ assistantId, name, posture, restricted, hold, vrm_blendshapes: blendshapes });
			if (added && file) await uploadAnimation(added, file);
			return added ?? null;
		},
		update: async (pose, { blendshapes, name = pose.name, posture = pose.posture, hold = pose.hold }) => (await updatePose({ assistantId, pose, name, posture, hold, vrm_blendshapes: blendshapes })).data ?? null,
		remove: async ({ id }) => { if (id !== undefined) await deletePose({ assistantId, poseId: id }); },
		uploadAnimation,
		deleteAnimation: (pose) => deletePoseAnimation({ assistantId, pose }),
	};
}

/** The poses made for an assistant that is not created yet, which `appendTo` sends along with it. */
export function useStagedPoses(): StagedPoses {
	const dispatch = useAppDispatch();
	const [poses, setPoses] = useState<StagedPose[]>([]);

	/** Keeps a pose unless another one of its posture has the name already. Returns it, or null. */
	const keep = (pose: PoseInForm) => {
		if (poses.some(({ id, name, posture }) => id !== pose.id && name === pose.name && posture === pose.posture)) {
			dispatch(toastShown(`A ${pose.posture} pose named "${pose.name}" already exists`, 'error'));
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
