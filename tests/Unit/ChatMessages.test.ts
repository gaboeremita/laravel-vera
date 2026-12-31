import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onOwnLines, shownCharts } from '../../resources/js/utils/charts.ts';
import { attachReportExport, readReply, sentMessage, storedMessage } from '../../resources/js/utils/chatMessages.ts';
import { fromPartial } from './fromPartial.ts';
import type { Chart } from '../../resources/js/utils/charts.ts';
import type { Portrait } from '../../resources/js/types/assistants.ts';
import type { ChatMessage, ReportExport, ToolCall } from '../../resources/js/types/chat.ts';
import type { StoredMessage } from '../../resources/js/utils/chatMessages.ts';

const avatar: Portrait = { portraitType: 'avatar3d', poseNames: ['wave'], emotionNames: [] };
const picture: Portrait = { portraitType: 'image', poseNames: [], emotionNames: ['happy', 'default'] };

test('a stored reply is shown without its tags, with the emotion only a picture has', () => {
	const stored = fromPartial<StoredMessage>({ id: 1, role: 'assistant', content: 'Hello [wave] [happy] there.', thinking: null, image_url: null });
	assert.equal(storedMessage(stored, avatar).content, 'Hello [happy] there.');
	assert.equal(storedMessage(stored, avatar).emotion, null);
	assert.deepEqual([storedMessage(stored, picture).emotion, storedMessage(stored, picture).content], ['happy', 'Hello [wave] there.']);
});

test('a stored report shows its charts where it places them', () => {
	const chart = fromPartial<Chart>({ id: 'abc123', title: 'Sales' });
	const toolCalls = fromPartial<ToolCall[]>([{ name: 'show_chart', result: { chart } }, { name: 'deliver_report', result: { status: 'delivered' } }]);
	for (const portrait of [avatar, picture]) {
		const report = storedMessage({ id: 3, role: 'assistant', content: '[emotion: happy]\n# Sales\n\nThey fell.\n\n[chart:abc123]\n\nPrices rose.', thinking: null, tool_calls: toolCalls }, portrait);
		assert.equal(onOwnLines(report.content), '# Sales\n\nThey fell.\n\n[chart:abc123]\n\nPrices rose.');
		assert.deepEqual(shownCharts(report.toolCalls), [chart]);
	}
});

test('a stored reply keeps what its model calls used', () => {
	const usage = [{ prompt_tokens: 12 }, { prompt_tokens: 30 }];

	assert.deepEqual(storedMessage({ id: 4, role: 'assistant', content: 'Hello.', usage }, picture).usage, usage);
});

test('a report keeps its saved id so a later PDF request can attach to it', () => {
	const [report] = readReply(fromPartial({ assistantMessageId: 11, content: '# Sales' }), picture, 'temp-1').messages;
	const reportExport = fromPartial<ReportExport>({ id: 7, reportMessageId: 11, status: 'queued' });
	const [laterReport] = readReply(fromPartial({ assistantMessageId: 12, content: '# Finance', reportExport }), picture, 'temp-2').messages;
	assert.ok(report && laterReport);

	assert.deepEqual([report?.id, report?.reportExport], [11, null]);
	assert.deepEqual(attachReportExport([report, laterReport], reportExport).map((message) => message.reportExport), [reportExport, null]);
});

test('a stored message of the user is shown as they wrote it', () => {
	assert.equal(storedMessage({ id: 2, role: 'user', content: 'I feel [happy]' }, picture).content, 'I feel [happy]');
});

test('the expression the server sends is used, and the text is left alone', () => {
	const reply = readReply(fromPartial({ content: 'Hi [happy]', emotion: 'default', intimate: false, pose: 'wave' }), avatar, 'temp-1');
	assert.deepEqual([reply.pose, reply.text], ['wave', 'Hi [happy]']);
});

test('the expression is read from the text when the server sends none', () => {
	assert.deepEqual(readReply(fromPartial({ content: '[pose: wave] Hi' }), avatar, 'temp-1').pose, 'wave');
	const { emotion, text } = readReply(fromPartial({ content: '[emotion: happy] Hi' }), picture, 'temp-1');
	assert.deepEqual([emotion, text], ['happy', 'Hi']);
});

test('an empty reply says the signal was lost, unless it brings a picture or a video', () => {
	assert.equal(readReply(fromPartial({ content: '', pose: null }), avatar, 'temp-1').text, '...signal lost. Try again.');
	const [reply] = readReply(fromPartial({ content: '', pose: null, image_url: '/cat.png' }), avatar, 'temp-1').messages;
	assert.deepEqual([reply?.content, reply?.image], ['', '/cat.png']);
});

test('pictures and videos made by tools come before the reply, each with its own id', () => {
	const toolCalls = fromPartial<ToolCall[]>([{ result: { image_url: '/cat.png' } }, { result: null }, { result: { video_id: 8, enhanced_prompt: 'A cat' } }]);
	const { messages } = readReply(fromPartial({ content: 'Here.', pose: null, tool_calls: toolCalls }), avatar, 'temp-1');
	assert.deepEqual(messages.map((message) => message.id), ['temp-1-image-0', 'temp-1-video-0', 'temp-1-reply']);
	assert.deepEqual([messages[1]?.video?.status, messages[1]?.video?.prompt, messages[2]?.toolCalls], ['queued', 'A cat', toolCalls]);
});

test('the sent message keeps what the server stored and underlines the terms it found missing', () => {
	const sent: ChatMessage = { id: 'temp-1', role: 'user', content: '/creator secret Hello' };
	assert.equal(sentMessage(sent, { userContent: 'Hello' }).content, 'Hello');
	assert.deepEqual(sentMessage(sent, { userContent: null, missingTerms: [] }), sent);
	assert.deepEqual(sentMessage(sent, { userContent: null, missingTerms: [{ target: 'cat', ranges: [[0, 3]] }, { target: 'hat', ranges: [[5, 6]] }] }).underlines, [[0, 3], [5, 6]]);
});
