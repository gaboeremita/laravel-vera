import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';

/** The active assistant's expressions, poses and kind of portrait. */
export function useEmotions(addToast) {
	const [emotions, setEmotions] = useState([]);
	const [poses, setPoses] = useState([]);
	const [portraitType, setPortraitType] = useState('image');
	const [vrmUrl, setVrmUrl] = useState(null);
	const [hovers, setHovers] = useState(false);
	const [shimmers, setShimmers] = useState(false);

	const fetchEmotions = async (assistantId) => {
		try {
			const data = await readJson(await api.get(route('emotions.index', { assistant: assistantId })));
			setEmotions(data.emotions ?? []);
			setPoses(data.poses ?? []);
			setPortraitType(data.portrait_type ?? 'image');
			setVrmUrl(data.vrm_url ?? null);
			setHovers(data.hovers === true);
			setShimmers(data.shimmers === true);
		} catch (error) {
			addToast(error.message || 'Failed to load the expressions', 'error');
		}
	};

	const emotionNames = emotions.map((e) => e.name);

	const getImageUrl = (name) => {
		return emotions.find((e) => e.name === name)?.image_url || null;
	};

	const getVideoUrl = (name) => {
		return emotions.find((e) => e.name === name)?.video_url || null;
	};

	const getVrmBlendshapes = (name) => {
		return emotions.find((e) => e.name === name)?.vrm_blendshapes || [];
	};

	const getPoseBlendshapes = (name) => {
		return poses.find((p) => p.name === name)?.vrm_blendshapes || [];
	};

	const getPoseAnimationUrl = (name) => {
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
