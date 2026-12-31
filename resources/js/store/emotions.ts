import { route } from 'ziggy-js';
import type { SavedEmotion } from '../types/assistants.ts';
import { toFormData } from '../utils/api.ts';
import { serverApi } from './serverApi.ts';

interface NewEmotion {
	assistantId: number;
	name: string;
	image: File;
	restricted: boolean;
}

interface EmotionOfAssistant {
	assistantId: number;
	emotionId: number | string;
}

export const { useAddEmotionMutation, useReplaceEmotionImageMutation, useDeleteEmotionMutation } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		addEmotion: build.mutation<SavedEmotion, NewEmotion>({
			query: ({ assistantId, name, image, restricted }) => ({
				url: route('assistants.emotions.store', { assistant: assistantId }),
				method: 'POST',
				body: toFormData({ name, image, restricted: restricted ? '1' : null }),
				success: restricted ? 'Restricted emotion added' : 'Emotion added',
				failure: 'Failed to add emotion',
			}),
			invalidatesTags: ['Assistant'],
		}),
		replaceEmotionImage: build.mutation<SavedEmotion, EmotionOfAssistant & { image: File }>({
			query: ({ assistantId, emotionId, image }) => ({
				url: route('assistants.emotions.update', { assistant: assistantId, emotion: emotionId }),
				method: 'POST',
				body: toFormData({ image }),
				success: 'Image updated',
				failure: 'Failed to update emotion',
			}),
			invalidatesTags: ['Assistant'],
		}),
		deleteEmotion: build.mutation<unknown, EmotionOfAssistant>({
			query: ({ assistantId, emotionId }) => ({
				url: route('assistants.emotions.destroy', { assistant: assistantId, emotion: emotionId }),
				method: 'DELETE',
				success: 'Emotion deleted',
				failure: 'Failed to delete emotion',
			}),
			invalidatesTags: ['Assistant'],
		}),
	}),
});
