import type { AssistantBody } from '../utils/assistantBody.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import type { SentimentDefinition } from '../utils/sentiments.ts';

export type Posture = 'standing' | 'sitting' | 'lying' | 'reclining' | 'swimming';

export interface ExpressionWeight {
	expression: string;
	weight: number;
}

export type PortraitType = 'image' | 'avatar3d';

export type AssistantKind = 'assistant' | 'world_npc';

export type AssistantMode = 'assistant' | 'agent';

/** How an assistant shows what they feel: an avatar strikes one of its poses, and any other portrait shows one of its emotions. */
export interface Portrait {
	portraitType: PortraitType;
	poseNames: string[];
	emotionNames: string[];
}

/** An emotion as the server sends it. */
export interface SavedEmotion {
	id: number;
	name: string;
	image_url: string | null;
	video_url?: string | null;
	vrm_blendshapes: ExpressionWeight[] | null;
}

/** A pose as the server sends it. */
export interface SavedPose {
	id: number;
	name: string;
	posture: Posture;
	restricted: boolean;
	hold: boolean;
	vrm_blendshapes: ExpressionWeight[] | null;
	animation_url: string | null;
	animation_original_name: string | null;
}

export interface TermRuleSettings {
	section: string | null;
	markTerms: boolean;
	swapInvariant: boolean;
	highlightMissing: boolean;
}

/** An assistant as the server sends it. */
export interface Assistant {
	id: number;
	name: string;
	slug: string;
	description: string | null;
	opening_message: string | null;
	prompt: PromptSections | null;
	agent_config: { termRules: TermRuleSettings };
	archive_id: number | null;
	mode: AssistantMode;
	portrait_type: PortraitType;
	hovers: boolean;
	shimmers: boolean;
	shows_sources: boolean;
	body: AssistantBody;
	vrm_url: string | null;
	vrm_original_name: string | null;
	vrm_lod_url: string | null;
	image_url: string | null;
	emotions: SavedEmotion[];
	restricted_emotions: SavedEmotion[];
	poses: SavedPose[];
	tools: string[];
	sentimentDefinitions: SentimentDefinition[];
}
