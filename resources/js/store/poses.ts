import { route } from 'ziggy-js';
import type { ExpressionWeight, Posture, SavedPose } from '../types/assistants.ts';
import { toFormData } from '../utils/api.ts';
import { assistantsApi } from './assistants.ts';
import { serverApi } from './serverApi.ts';

/** Which pose a change is about. The default pose of a posture has routes of its own, which create it when the assistant has none yet. */
interface PoseOfAssistant {
	assistantId: number;
	pose: { id?: number | string; name: string; posture: Posture };
}

interface NewPose {
	assistantId: number;
	name: string;
	posture: Posture;
	restricted: boolean;
	hold: boolean;
	vrm_blendshapes: ExpressionWeight[];
}

interface PoseUpdate extends PoseOfAssistant {
	name: string;
	posture: Posture;
	hold?: boolean;
	vrm_blendshapes: ExpressionWeight[];
}

/** The id of a pose with routes by id, or null for the default pose of a posture. */
const ownIdOf = ({ id, name }: PoseOfAssistant['pose']) => (name === 'default' ? null : id ?? null);

export const {
	useAddPoseMutation,
	useUpdatePoseMutation,
	useDeletePoseMutation,
	useUploadPoseAnimationMutation,
	useDeletePoseAnimationMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		addPose: build.mutation<SavedPose, NewPose>({
			query: ({ assistantId, ...pose }) => ({
				url: route('assistants.poses.store', { assistant: assistantId }),
				method: 'POST',
				body: pose,
				success: pose.restricted ? 'Restricted pose added' : 'Pose added',
				failure: 'Failed to add pose',
			}),
			invalidatesTags: ['Assistant'],
		}),
		/** The saved pose shows at once, because its form lets go of what the user typed as soon as it is saved. */
		updatePose: build.mutation<SavedPose, PoseUpdate>({
			query: ({ assistantId, pose, name, posture, hold, vrm_blendshapes }) => {
				const id = ownIdOf(pose);
				return {
					url: id === null ? route('assistants.poses.default.update', { assistant: assistantId }) : route('assistants.poses.update', { assistant: assistantId, pose: id }),
					method: 'POST',
					body: id === null ? { posture, vrm_blendshapes } : { name, posture, hold, vrm_blendshapes },
					success: 'Pose saved',
					failure: 'Failed to save pose',
				};
			},
			onQueryStarted: async ({ assistantId }, { dispatch, queryFulfilled }) => {
				const show = (saved: SavedPose) => dispatch(assistantsApi.util.updateQueryData('assistant', assistantId, ({ poses }) => {
					const shown = poses.find(({ id }) => id === saved.id);
					if (shown) Object.assign(shown, saved);
					else poses.push(saved);
				}));
				await queryFulfilled.then(({ data }) => show(data), () => undefined);
			},
			invalidatesTags: ['Assistant'],
		}),
		deletePose: build.mutation<unknown, { assistantId: number; poseId: number | string }>({
			query: ({ assistantId, poseId }) => ({
				url: route('assistants.poses.destroy', { assistant: assistantId, pose: poseId }),
				method: 'DELETE',
				success: 'Pose deleted',
				failure: 'Failed to delete pose',
			}),
			invalidatesTags: ['Assistant'],
		}),
		uploadPoseAnimation: build.mutation<SavedPose, PoseOfAssistant & { animation: File }>({
			query: ({ assistantId, pose, animation }) => {
				const id = ownIdOf(pose);
				return {
					...(id === null
						? { url: route('assistants.poses.default.animation.store', { assistant: assistantId }), body: toFormData({ animation, posture: pose.posture }) }
						: { url: route('assistants.poses.animation.store', { assistant: assistantId, pose: id }), body: toFormData({ animation }) }),
					method: 'POST',
					success: 'Pose animation uploaded',
					failure: 'Failed to upload pose animation',
				};
			},
			invalidatesTags: ['Assistant'],
		}),
		deletePoseAnimation: build.mutation<unknown, PoseOfAssistant>({
			query: ({ assistantId, pose }) => {
				const id = ownIdOf(pose);
				return {
					url: id === null
						? route('assistants.poses.default.animation.destroy', { assistant: assistantId, posture: pose.posture })
						: route('assistants.poses.animation.destroy', { assistant: assistantId, pose: id }),
					method: 'DELETE',
					success: 'Pose animation deleted',
					failure: 'Failed to delete pose animation',
				};
			},
			invalidatesTags: ['Assistant'],
		}),
	}),
});
