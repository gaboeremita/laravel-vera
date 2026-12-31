import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assistantPayload, newAssistantDetails, toAssistantDetails } from '../../resources/js/utils/assistantDetails.ts';
import { fromPartial } from './fromPartial.ts';
import type { Assistant } from '../../resources/js/types/assistants.ts';

const savedAssistant = fromPartial<Assistant>({
	name: 'Vera',
	slug: 'vera',
	description: null,
	opening_message: 'Hello.',
	archive_id: 3,
	mode: 'agent',
	portrait_type: 'avatar3d',
	body: 'humanoid',
	hovers: true,
	shimmers: false,
	shows_sources: true,
	agent_config: { termRules: { section: 'Terms', markTerms: true, swapInvariant: false, highlightMissing: false } },
	sentimentDefinitions: [],
	tools: ['ask_user', 'go_to'],
});

test('a saved assistant can be edited and saved again with everything but its body, which is fixed when it is created', () => {
	const payload = assistantPayload(toAssistantDetails(savedAssistant), false);

	assert.deepEqual({ ...payload, body: savedAssistant.body }, savedAssistant);
});

test('text is sent without the spaces around it, and an empty field as none', () => {
	const details = { ...newAssistantDetails(false), name: ' Vera ', slug: ' vera ', description: '   ', archiveId: '7' };

	const payload = assistantPayload(details, false);

	assert.equal(payload.name, 'Vera');
	assert.equal(payload.slug, 'vera');
	assert.equal(payload.description, null);
	assert.equal(payload.opening_message, null);
	assert.equal(payload.archive_id, 7);
});

test('an NPC has no term rules or sentiments to send', () => {
	const payload = assistantPayload(newAssistantDetails(true), true);

	assert.equal(payload.portrait_type, 'avatar3d');
	assert.equal('agent_config' in payload, false);
	assert.equal('sentimentDefinitions' in payload, false);
});
