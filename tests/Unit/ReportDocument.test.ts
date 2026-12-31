import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageMarginStyles, tableColumnGroups, reportColors } from '../../resources/js/reports/reportDocument.ts';
import { attachReportExport, readReply, sentMessage, storedMessage } from '../../resources/js/utils/chatMessages.ts';
import { fromPartial } from './fromPartial.ts';
import type { ChatReply } from '../../resources/js/utils/chatMessages.ts';
import type { ReportExport } from '../../resources/js/types/chat.ts';
import type { Portrait } from '../../resources/js/types/assistants.ts';

test('uses configured colors and supplies each missing color independently', () => {
	assert.deepEqual(reportColors({ mainColor: '#123456', secondColor: 'invalid', thirdColor: '#CAFE00' }), {
		'--brand-primary': '#123456',
		'--brand-secondary': '#18212c',
		'--brand-tertiary': '#CAFE00',
	});
});

test('puts the recipient, date and title in the page margins without letting them end the CSS string', () => {
	const css = pageMarginStyles({
		title: 'Sales "Q3" \\ <2026>',
		preparedFor: 'Sam',
		writtenAt: '2026-12-15T12:00:00Z',
		brand: fromPartial({ name: 'Northwind', logo: null }),
	}, null);
	assert.ok(css.includes('content: "Sales \\22 Q3\\22  \\5c  \\3c 2026>"'));
	assert.ok(css.includes('content: "Prepared for Sam" "\\a" "15 December 2026"'));
	assert.ok(css.includes('content: "Northwind"'));
});

test('keeps every wide table column and repeats the identifying column', () => {
	assert.deepEqual(tableColumnGroups(6, 9), [[0, 1, 2, 3, 4, 5]]);
	assert.deepEqual(tableColumnGroups(12, 9), [[0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 9, 10, 11]]);
});

test('shows the PDF action on the same assistant report in live replies and history', () => {
	const portrait = fromPartial<Portrait>({ emotionNames: [] });
	const reportExport = fromPartial<ReportExport>({ id: 42, reportMessageId: 5, status: 'ready', title: 'Quarterly report' });
	const live = readReply(fromPartial({ content: '# Quarterly report', assistantMessageId: 5, reportExport }), portrait, 'temp');
	const stored = storedMessage({ id: 5, role: 'assistant', content: '# Quarterly report', isReport: true, reportExport }, portrait);

	for (const message of [live.messages.at(-1), stored]) {
		assert.equal(message?.id, 5);
		assert.equal(message?.isReport, true);
		assert.deepEqual(message?.reportExport, reportExport);
	}
	assert.equal(sentMessage({ id: 9, role: 'user', content: '/export-pdf' }, fromPartial<ChatReply>({ reportExport })).reportExport, undefined);
});

test('retains a download action for older reports and updates only the selected report', () => {
	const portrait = fromPartial<Portrait>({ emotionNames: [] });
	const historical = storedMessage({ id: 5, role: 'assistant', content: '# Old', isReport: true, reportExport: null }, portrait);
	const other = storedMessage({ id: 6, role: 'assistant', content: 'Another answer' }, portrait);
	const result = fromPartial<ReportExport>({ id: 42, reportMessageId: 5, status: 'queued' });

	assert.equal(historical.isReport, true);
	assert.equal(historical.reportExport, null);
	assert.deepEqual(attachReportExport([historical, other], result), [{ ...historical, reportExport: result }, other]);
});
