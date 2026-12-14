import { toSentimentPayload, toSentimentRows } from './sentiments.js';

const NO_TERM_RULES = { section: null, markTerms: false, swapInvariant: false, highlightMissing: false };

/** The details a new assistant or NPC starts with in its form. */
export function newAssistantDetails(isNpc) {
	return {
		name: '',
		slug: '',
		description: '',
		openingMessage: '',
		archiveId: '',
		mode: 'assistant',
		portraitType: isNpc ? 'avatar3d' : 'image',
		body: 'humanoid',
		hovers: false,
		shimmers: false,
		termRules: NO_TERM_RULES,
		sentiments: [],
		mcpServerIds: [],
	};
}

/** A saved assistant's details as the form edits them, with the MCP servers it is connected to. */
export function toAssistantDetails(assistant, mcpServerIds = []) {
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
		termRules: assistant.agent_config?.termRules ?? NO_TERM_RULES,
		sentiments: toSentimentRows(assistant.sentimentDefinitions),
		mcpServerIds,
	};
}

/** What the server saves of the details. Term rules and sentiments are an assistant's only. */
export function assistantPayload(details, isNpc) {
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
		...(!isNpc && { agent_config: { termRules: details.termRules }, sentimentDefinitions: toSentimentPayload(details.sentiments) }),
	};
}
