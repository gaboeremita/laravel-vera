import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createConversationClaims } from '../../../resources/js/components/world/residents/conversationClaims.js';

test('only one resident at a time can walk up to somebody', () => {
	const claims = createConversationClaims();

	assert.equal(claims.claim(1, 2), true);
	assert.equal(claims.claim(1, 2), true);
	assert.equal(claims.claim(3, 2), false);
	assert.equal(claims.claimerOf(2), 1);
});

test('only whoever holds a claim can release it', () => {
	const claims = createConversationClaims();
	claims.claim(1, 'user');

	claims.release(3, 'user');
	assert.equal(claims.claimerOf('user'), 1);

	claims.release(1, 'user');
	assert.equal(claims.claimerOf('user'), null);
});

test('a claim between residents involves both, and one on the user involves nobody', () => {
	const claims = createConversationClaims();
	claims.claim(1, 2);
	claims.claim(3, 'user');

	assert.deepEqual([1, 2, 3].map(claims.involves), [true, true, false]);
});

test('residents in a conversation or a claim are listed with who they are busy with', () => {
	const claims = createConversationClaims();
	claims.claim(1, 2);
	claims.claim(5, 'user');

	assert.deepEqual(claims.busyResidents([{ residentIds: [3, 4] }]), [
		{ id: 3, talkingWith: 4 },
		{ id: 4, talkingWith: 3 },
		{ id: 2, talkingWith: 1 },
		{ id: 1, talkingWith: 2 },
	]);
});
