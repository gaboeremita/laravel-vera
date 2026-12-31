import type { Chart } from '../utils/charts.ts';
import type { McpActionRequest } from '../utils/mcpActions.ts';
import type { TextRange } from '../utils/termHighlights.ts';
import type { TokenUsage } from '../utils/usage.ts';

/** What a tool returned. Each tool has fields of its own; the ones named here are those the chat shows in a special way. */
export interface ToolResult {
	[field: string]: unknown;
	error?: string;
	chart?: Chart;
	mcpAction?: McpActionRequest;
	subagentRun?: string;
	image_url?: string;
	video_id?: number;
	enhanced_prompt?: string;
}

/** A tool an assistant called. One that is still running has no `result` yet, and a failed one has null. */
export interface ToolCall {
	name: string;
	arguments?: Record<string, unknown>;
	result?: ToolResult | null;
	error?: string | null;
	isRunning?: boolean;
}

/** What a run stopped at before it was finished. */
export type RunLimit = 'steps' | 'time' | 'attempts';

/** How far an assistant is with an answer they go on with by themself. */
export type ContinuationStatus = 'writing' | 'done' | 'failed';

/** A conversation of the user with one of their assistants. */
export interface ConversationOfAssistant {
	assistantId: number;
	conversationId: number;
}

export interface ChatVideo {
	id: number;
	status: 'queued' | 'generating' | 'completed' | 'failed';
	url: string | null;
	prompt: string;
	duration?: number | null;
	aspect_ratio?: string | null;
	failure_reason: string | null;
}

export interface ReportExport {
	id: number;
	reportMessageId: number | null;
	status: 'waiting_for_report' | 'queued' | 'ready' | 'failed';
	title: string | null;
	filename: string;
	size: number | null;
	createdAt: string | null;
}

/** A term the reply left out, and where it is in the user's message. */
export interface MissingTerm {
	target: string;
	ranges: TextRange[];
}

/** Whoever takes part in a conversation. */
export interface ConversationParty {
	type: 'assistant' | 'user';
	id: number;
	name: string;
}

/** A conversation in the list of every one the user can read. */
export interface ConversationSummary {
	id: number;
	title: string | null;
	status: 'active' | 'paused';
	owner: ConversationParty | null;
	counterpart: ConversationParty | null;
	world: { id: number; name: string } | null;
	worldSessionId: number | null;
	updatedAt: string | null;
}

/** A conversation as somebody who isn't in it reads it. */
export interface ConversationTranscript extends ConversationSummary {
	messages: { id: number; speaker: ConversationParty | null; content: string; charts: Chart[]; createdAt: string | null }[];
}

/** A message as the chat shows it. One the server hasn't stored yet has a text for its id. */
export interface ChatMessage {
	id: number | string;
	role: string;
	content: string;
	thinking?: string | null;
	image?: string | null;
	video?: ChatVideo | null;
	emotion?: string | null;
	pose?: string | null;
	toolCalls?: ToolCall[] | null;
	usage?: TokenUsage[] | null;
	limitReached?: RunLimit | null;
	isReport?: boolean;
	reportExport?: ReportExport | null;
	systemPrompt?: string | null;
	ttsInstructions?: string | null;
	audioBase64?: string | null;
	audioContentType?: string | null;
	missingTerms?: MissingTerm[] | null;
	underlines?: TextRange[];
	loading?: boolean;
	startedAt?: number | null;
	generatingImage?: boolean;
	isBeforeText?: boolean;
	latestToolCall?: ToolCall | null;
}
