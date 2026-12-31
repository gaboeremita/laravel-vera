import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPiece, liveMessage } from '../../resources/js/utils/liveReply.ts';
import type { Portrait } from '../../resources/js/types/assistants.ts';
import type { ToolCall } from '../../resources/js/types/chat.ts';
import type { LiveReply, ReplyPiece } from '../../resources/js/utils/liveReply.ts';

const piece = (position: number, text: string, { kind = 'reply', replyId = 'one' }: Partial<ReplyPiece> = {}): ReplyPiece => ({ replyId, position, kind, text });
const heard = (...pieces: ReplyPiece[]) => pieces.reduce<LiveReply | null>(addPiece, null);
const portrait: Portrait = { portraitType: 'image', poseNames: [], emotionNames: ['happy'] };

test('the pieces of a reply add up, the thinking apart from the text', () => {
	const live = heard(piece(0, 'Let me ', { kind: 'thinking' }), piece(1, 'see.', { kind: 'thinking' }), piece(2, 'We '), piece(3, 'do.'));

	assert.deepEqual([live?.thinking, live?.reply], ['Let me see.', 'We do.']);
});

test('nothing is added after a lost piece', () => {
	assert.equal(heard(piece(0, 'We '), piece(2, 'not '), piece(3, 'now.'))?.reply, 'We ');
	assert.equal(heard(piece(1, 'do.')), null);
});

test('a new reply takes the place of an older one, which adds nothing more', () => {
	const live = heard(piece(0, 'Old '), piece(0, 'New ', { replyId: 'two' }), piece(1, 'text.'), piece(1, 'text.', { replyId: 'two' }));

	assert.equal(live?.reply, 'New text.');
});

test('a source is marked only once its description has come, and a chart is left for the complete reply', () => {
	const reply = '[emotion: happy] Sales fell.[^abc123]\n\n[chart:def456]\n\nCosts rose.[^aaa111]\n\n[^abc123]: The sales table.';

	assert.equal(liveMessage(heard(piece(0, reply)), [], portrait).content, 'Sales fell.[^abc123]\n\nCosts rose.\n\n[^abc123]: The sales table.');
});

test('the thinking stays open only before the text', () => {
	const thinking = heard(piece(0, 'Let me see.', { kind: 'thinking' }));

	assert.deepEqual([thinking, addPiece(thinking, piece(1, 'We do.'))].map((live) => liveMessage(live, [], portrait).isBeforeText), [true, false]);
});

test('the latest tool call stands apart from the earlier ones, also before anything is written', () => {
	const calls = ['run_query', 'run_program', 'show_chart'].map((name) => ({ name, error: null, isRunning: false }));
	const shown = (toolCalls: ToolCall[]) => {
		const { toolCalls: earlier, latestToolCall } = liveMessage(null, toolCalls, portrait);
		return [earlier?.map(({ name }) => name), latestToolCall?.name];
	};

	assert.deepEqual(shown([]), [[], undefined]);
	assert.deepEqual(shown(calls.slice(0, 1)), [[], 'run_query']);
	assert.deepEqual(shown(calls), [['run_query', 'run_program'], 'show_chart']);
});
