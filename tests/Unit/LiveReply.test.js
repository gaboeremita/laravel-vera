import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPiece, liveMessage } from '../../resources/js/utils/liveReply.js';

const piece = (position, text, { kind = 'reply', replyId = 'one' } = {}) => ({ replyId, position, kind, text });
const heard = (...pieces) => pieces.reduce(addPiece, null);
const portrait = { portraitType: 'image', poseNames: [], emotionNames: ['happy'] };

test('the pieces of a reply add up, the thinking apart from the text', () => {
	const live = heard(piece(0, 'Let me ', { kind: 'thinking' }), piece(1, 'see.', { kind: 'thinking' }), piece(2, 'We '), piece(3, 'do.'));

	assert.deepEqual([live.thinking, live.reply], ['Let me see.', 'We do.']);
});

test('nothing is added after a lost piece', () => {
	assert.equal(heard(piece(0, 'We '), piece(2, 'not '), piece(3, 'now.')).reply, 'We ');
	assert.equal(heard(piece(1, 'do.')), null);
});

test('a new reply takes the place of an older one, which adds nothing more', () => {
	const live = heard(piece(0, 'Old '), piece(0, 'New ', { replyId: 'two' }), piece(1, 'text.'), piece(1, 'text.', { replyId: 'two' }));

	assert.equal(live.reply, 'New text.');
});

test('a source is marked only once its description has come, and a chart is left for the complete reply', () => {
	const reply = '[emotion: happy] Sales fell.[^abc123]\n\n[chart:def456]\n\nCosts rose.[^aaa111]\n\n[^abc123]: The sales table.';

	assert.equal(liveMessage(heard(piece(0, reply)), [], portrait).content, 'Sales fell.[^abc123]\n\nCosts rose.\n\n[^abc123]: The sales table.');
});

test('the assistant is thinking until the text starts', () => {
	const thinking = heard(piece(0, 'Let me see.', { kind: 'thinking' }));

	assert.equal(liveMessage(thinking, [], portrait).loading, true);
	assert.equal(liveMessage(addPiece(thinking, piece(1, 'We do.')), [], portrait).loading, false);
});

test('the tools called show before anything is written', () => {
	const toolCalls = [{ name: 'run_query', error: null, isRunning: true }];

	const { content, loading, toolCalls: shown } = liveMessage(null, toolCalls, portrait);

	assert.deepEqual([content, loading, shown], ['', true, toolCalls]);
});
