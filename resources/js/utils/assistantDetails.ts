import type { Assistant, AssistantMode, PortraitType, TermRuleSettings } from '../types/assistants.ts';
import type { AssistantBody } from './assistantBody.ts';
import type { McpConnections } from './mcpConnections.ts';
import { toSentimentPayload, toSentimentRows } from './sentiments.ts';
import type { SentimentRow } from './sentiments.ts';

/** An assistant or NPC as its form edits it. */
export interface AssistantDetails {
	name: string;
	slug: string;
	description: string;
	openingMessage: string;
	archiveId: number | string;
	mode: AssistantMode;
	portraitType: PortraitType;
	body: AssistantBody;
	hovers: boolean;
	shimmers: boolean;
	showsSources: boolean;
	termRules: TermRuleSettings;
	sentiments: SentimentRow[];
	tools: string[] | null;
	mcpConnections: McpConnections;
}

/** Some of the details with other values, or a function that gives them from the current details. */
export type DetailsChange = Partial<AssistantDetails> | ((current: AssistantDetails) => Partial<AssistantDetails>);

/** The details as the server saves them. */
export interface AssistantPayload extends Pick<Assistant, 'name' | 'slug' | 'description' | 'opening_message' | 'archive_id' | 'mode' | 'portrait_type' | 'hovers' | 'shimmers'> {
	tools?: string[];
	shows_sources?: boolean;
	agent_config?: { termRules: TermRuleSettings };
	sentimentDefinitions?: ReturnType<typeof toSentimentPayload>;
}

const NO_TERM_RULES: TermRuleSettings = { section: null, markTerms: false, swapInvariant: false, highlightMissing: false };

/** The details a new assistant or NPC starts with in its form. `tools` is null until one is picked, which gives them the ones their kind starts with. */
export function newAssistantDetails(isNpc: boolean): AssistantDetails {
	return {
		name: '',
		slug: '',
		description: '',
		openingMessage: '',
		archiveId: '',
		mode: isNpc ? 'agent' : 'assistant',
		portraitType: isNpc ? 'avatar3d' : 'image',
		body: 'humanoid',
		hovers: false,
		shimmers: false,
		showsSources: false,
		termRules: NO_TERM_RULES,
		sentiments: [],
		tools: null,
		mcpConnections: {},
	};
}

/** A saved assistant's details as the form edits them, with its MCP server connections. */
export function toAssistantDetails(assistant: Assistant, mcpConnections: McpConnections = {}): AssistantDetails {
	return {
		name: assistant.name,
		slug: assistant.slug,
		description: assistant.description ?? '',
		openingMessage: assistant.opening_message ?? '',
		archiveId: assistant.archive_id ?? '',
		mode: assistant.mode,
		portraitType: assistant.portrait_type,
		body: assistant.body,
		hovers: assistant.hovers,
		shimmers: assistant.shimmers,
		showsSources: assistant.shows_sources,
		termRules: assistant.agent_config.termRules,
		sentiments: toSentimentRows(assistant.sentimentDefinitions),
		tools: assistant.tools,
		mcpConnections,
	};
}

/** The details with the changes applied; `changes` may also be a function of the current details. */
export function withChanges(current: AssistantDetails, changes: DetailsChange): AssistantDetails {
	return { ...current, ...(typeof changes === 'function' ? changes(current) : changes) };
}

/** What the server saves of the details. Sources, term rules and sentiments are an assistant's only. */
export function assistantPayload(details: AssistantDetails, isNpc: boolean): AssistantPayload {
	return {
		name: details.name.trim(),
		slug: details.slug.trim(),
		description: details.description.trim() || null,
		opening_message: details.openingMessage.trim() || null,
		archive_id: details.archiveId ? Number(details.archiveId) : null,
		mode: details.mode,
		portrait_type: details.portraitType,
		hovers: details.hovers,
		shimmers: details.shimmers,
		...(details.tools && { tools: details.tools }),
		...(!isNpc && { shows_sources: details.showsSources, agent_config: { termRules: details.termRules }, sentimentDefinitions: toSentimentPayload(details.sentiments) }),
	};
}
