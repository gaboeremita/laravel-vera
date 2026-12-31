import { skipToken } from '@reduxjs/toolkit/query/react';
import { NO_EXPRESSIONS, useExpressionsQuery } from '../../store/expressions.ts';
import { useAppSelector } from '../../store/hooks.ts';
import Portrait from './Portrait.tsx';

/** The portrait of the assistant whose pages are open, striking what they last expressed. */
export default function ActivePortrait() {
	const { assistantId, conversationId, emotion, pose, loopingPose, worldPortraitUrl } = useAppSelector((state) => state.portrait);
	const { data: expressions = NO_EXPRESSIONS } = useExpressionsQuery(assistantId ?? skipToken);
	const emotionOf = (name: string) => expressions.emotions.find((entry) => entry.name === name);
	const poseOf = (name: string | null | undefined) => expressions.poses.find((entry) => entry.name === name);
	const struckPose = poseOf(pose?.name);
	const defaultPose = poseOf('default');
	const restingPose = poseOf(loopingPose) ?? defaultPose;

	return (
		<Portrait
			emotion={emotion}
			authenticated={true}
			hasAssistant={assistantId !== null}
			getImageUrl={(name) => emotionOf(name)?.image_url}
			getVideoUrl={(name) => emotionOf(name)?.video_url}
			getVrmBlendshapes={(name) => emotionOf(name)?.vrm_blendshapes ?? []}
			poseBlendshapes={struckPose?.vrm_blendshapes ?? []}
			poseAnimationUrl={struckPose?.animation_url}
			poseTriggerId={pose?.triggerId}
			poseName={pose?.name}
			defaultPoseBlendshapes={restingPose?.vrm_blendshapes ?? []}
			defaultPoseAnimationUrl={restingPose?.animation_url ?? defaultPose?.animation_url}
			portraitType={expressions.portrait_type}
			vrmUrl={expressions.vrm_url}
			hovers={expressions.hovers}
			shimmers={expressions.shimmers}
			assistantId={assistantId}
			conversationId={conversationId}
			worldPortraitUrl={worldPortraitUrl}
		/>
	);
}
