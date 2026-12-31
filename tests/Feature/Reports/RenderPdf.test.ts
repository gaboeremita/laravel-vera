import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import process from 'node:process';
import { test } from 'node:test';

test('prints a report with a table and a chart in Chrome, in the font of the reports', () => {
	assert.ok(existsSync('public/build/resources/js/reports/print.html'), 'Run npm run build first.');
	const report = {
		title: 'Quarterly sales',
		markdown: '# Quarterly sales\n\nSales grew.\n\n| Month | Sales |\n| --- | --- |\n| May | 12 |\n| June | 15 |\n\n[chart:sales]',
		charts: [{
			id: 'sales', type: 'bar', title: 'Sales by month', x: 'Month', value: 'Sales', unit: null, seriesBy: null, size: null, lines: [], rightAxis: [], rightUnit: null, reference: null,
			showsValues: true, isStacked: false, isHorizontal: false, hasEnteredFigures: false, hasCalculatedFigures: false, series: ['Sales'], points: [{ x: 'May', y: [12] }, { x: 'June', y: [15] }],
		}],
		preparedFor: 'Sam',
		writtenAt: '2026-12-15T12:00:00Z',
		brand: { name: 'Northwind', logo: null, logoIncludesName: false, darkLogo: false, mainColor: null, secondColor: null, thirdColor: null },
	};

	const { status, stdout, stderr } = spawnSync(process.execPath, ['resources/js/reports/render-pdf.mts'], { input: JSON.stringify(report), maxBuffer: 32 * 1024 * 1024 });

	assert.equal(status, 0, stderr.toString());
	const pdf = stdout.toString('latin1');
	assert.ok(pdf.startsWith('%PDF-'));
	assert.equal(pdf.match(/\/Type \/Page\b(?!s)/g)?.length, 1);
	assert.ok(/\/FontName \/\w+\+InstrumentSans/.test(pdf));
});
