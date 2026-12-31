import { useState } from 'react';
import { route } from 'ziggy-js';
import type { ExpressionWeight, PortraitType, SavedEmotion, SavedPose } from '../types/assistants.ts';
import { api, readJson } from '../utils/api.ts';
import { failureReason } from '../utils/reportChange.ts';
import type { AddToast } from './useToast.ts';

interface AssistantExpressions {
	portrait_type: PortraitType;
	hovers: boolean;
	shimmers: boolean;
	vrm_url: string | null;
	emotions: SavedEmotion[];
	poses: SavedPose[];
}

interface Emotions {
	poses: SavedPose[];
	emotionNames: string[];
	fetchEmotions: (assistantId: number | string) => Promise<void>;
	getImageUrl: (name: string | null) => string | null;
	getVideoUrl: (name: string | null) => string | null;
	getVrmBlendshapes: (name: string | null) => ExpressionWeight[];
	getPoseBlendshapes: (name: string | null) => ExpressionWeight[];
	getPoseAnimationUrl: (name: string | null) => string | null;
	portraitType: PortraitType;
	vrmUrl: string | null;
	hovers: boolean;
	shimmers: boolean;
}

/** The active assistant's expressions, poses and kind of portrait. */
export function useEmotions(addToast: AddToast): Emotions {
	const [emotions, setEmotions] = useState<SavedEmotion[]>([]);
	const [poses, setPoses] = useState<SavedPose[]>([]);
	const [portraitType, setPortraitType] = useState<PortraitType>('image');
	const [vrmUrl, setVrmUrl] = useState<string | null>(null);
	const [hovers, setHovers] = useState(false);
	const [shimmers, setShimmers] = useState(false);

	const fetchEmotions = async (assistantId: number | string) => {
		try {
			const data = await readJson<AssistantExpressions>(await api.get(route('emotions.index', { assistant: assistantId })));
			setEmotions(data.emotions ?? []);
			setPoses(data.poses ?? []);
			setPortraitType(data.portrait_type ?? 'image');
			setVrmUrl(data.vrm_url ?? null);
			setHovers(data.hovers === true);
			setShimmers(data.shimmers === true);
		} catch (error) {
			addToast(failureReason(error, 'Failed to load the expressions'), 'error');
		}
	};

	const emotionNames = emotions.map((e) => e.name);

	const getImageUrl = (name: string | null) => {
		return emotions.find((e) => e.name === name)?.image_url || null;
	};

	const getVideoUrl = (name: string | null) => {
		return emotions.find((e) => e.name === name)?.video_url || null;
	};

	const getVrmBlendshapes = (name: string | null) => {
		return emotions.find((e) => e.name === name)?.vrm_blendshapes || [];
	};

	const getPoseBlendshapes = (name: string | null) => {
		return poses.find((p) => p.name === name)?.vrm_blendshapes || [];
	};

	const getPoseAnimationUrl = (name: string | null) => {
		return poses.find((p) => p.name === name)?.animation_url || null;
	};

	return {
		poses,
		emotionNames,
		fetchEmotions,
		getImageUrl,
		getVideoUrl,
		getVrmBlendshapes,
		getPoseBlendshapes,
		getPoseAnimationUrl,
		portraitType,
		vrmUrl,
		hovers,
		shimmers,
	};
}
