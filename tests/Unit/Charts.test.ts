import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartColor, chartFlows, chartTable, chartTree, formatFigure, formatPosition, onOwnLines, shownCharts, unplacedCharts, waterfallAxis, waterfallBars } from '../../resources/js/utils/charts.ts';
import { fromPartial } from './fromPartial.ts';
import type { Chart } from '../../resources/js/utils/charts.ts';
import type { ToolCall } from '../../resources/js/types/chat.ts';

test('only the tool calls that drew a chart have one', () => {
	const chart = fromPartial<Chart>({ type: 'bar', title: 'Sales' });
	assert.deepEqual(shownCharts(fromPartial<ToolCall[]>([{ result: { result: 'Rows' } }, { result: null, error: 'No column' }, { result: { chart } }])), [chart]);
	assert.deepEqual(shownCharts(null), []);
});

test('a figure reads with its unit, and short on an axis', () => {
	assert.equal(formatFigure(-1200.5, '$'), `-$${(1200.5).toLocaleString()}`);
	assert.equal(formatFigure(12.5, '%'), `${(12.5).toLocaleString()}%`);
	assert.equal(formatFigure(30, 'orders'), '30 orders');
	assert.equal(formatFigure(30, 'orders', { isShort: true }), '30');
	assert.equal(formatFigure(7, null), '7');
});

test('a date from a database reads in words, and a category as it is', () => {
	assert.equal(formatPosition('2025-03-01T00:00:00.000Z'), '1 March 2025');
	assert.equal(formatPosition('Jan 2025'), 'Jan 2025');
	assert.equal(formatPosition(null), '');
});

test('a sankey lists a name once when amounts both reach and leave it', () => {
	const chart = { series: ['Online', 'Bikes'], points: [{ x: 'Europe', y: [5, null] }, { x: 'Online', y: [null, 5] }] };
	assert.deepEqual(chartFlows(chart), {
		nodes: [{ name: 'Europe' }, { name: 'Online' }, { name: 'Bikes' }],
		links: [{ source: 0, target: 1, value: 5 }, { source: 1, target: 2, value: 5 }],
	});
});

test('the table of a chart gives each series its own unit, and grouped parts a row each', () => {
	const sales = fromPartial<Chart>({ type: 'combo', x: 'month', unit: '$', rightAxis: ['orders'], rightUnit: 'orders', series: ['sales', 'orders'], points: [{ x: 'Jan', y: [10, null] }, { x: 'Feb', y: [20, 3] }] });
	assert.deepEqual(chartTable(sales), { columns: ['month', 'sales', 'orders'], rows: [['Jan', '$10', '—'], ['Feb', '$20', '3 orders']] });

	const parts = fromPartial<Chart>({ type: 'treemap', x: 'product', value: 'sales', unit: '$', seriesBy: 'category', series: ['Bikes', 'Clothing'], points: [{ x: 'Road', y: [10, null] }, { x: 'Cap', y: [null, 2] }] });
	assert.deepEqual(chartTable(parts), { columns: ['product', 'category', 'sales'], rows: [['Road', 'Bikes', '$10'], ['Cap', 'Clothing', '$2']] });
});

test('every slice gets a color of its own, however many there are', () => {
	const colors = Array.from({ length: 40 }, (_, index) => chartColor(index));
	assert.equal(new Set(colors).size, 40);
});

test('parts without groups fade from the largest to the smallest', () => {
	const parts = chartTree({ series: ['sales'], seriesBy: null, points: [{ x: 'Cap', y: [2] }, { x: 'Road', y: [10] }] });
	assert.deepEqual(parts.map(({ name }) => name), ['Road', 'Cap']);
	assert.match(parts[0]?.fill ?? '', /--chart-1\) 100%/);
	assert.match(parts[1]?.fill ?? '', /--chart-1\) 35%/);
});

test('a reply places a chart where it writes its id, and the app places the rest', () => {
	const [sales, costs] = [fromPartial<Chart>({ id: 'abc123', title: 'Sales' }), fromPartial<Chart>({ id: 'def456', title: 'Costs' })];
	const reply = 'Sales fell.\n\n[chart:abc123]\n\nWhy it fell. [chart:zzz999]';

	assert.equal(onOwnLines(reply), 'Sales fell.\n\n[chart:abc123]\n\nWhy it fell.\n\n[chart:zzz999]\n\n');
	const calls = fromPartial<ToolCall[]>([{ name: 'show_chart', result: { chart: sales } }, { name: 'show_chart', result: { chart: costs } }]);
	assert.deepEqual(unplacedCharts(reply, calls), [costs]);
	assert.deepEqual(unplacedCharts(reply, [...calls, fromPartial({ name: 'deliver_report', result: null, error: 'Start with its title' })]), [costs]);
	assert.deepEqual(unplacedCharts(reply, [...calls, fromPartial({ name: 'deliver_report', result: { status: 'delivered' } })]), []);
});

test('each step of a waterfall starts where the one before ended', () => {
	const points = [{ x: 'Budget', y: [-100], isTotal: true }, { x: 'Sales', y: [-10], isTotal: false }, { x: 'Salaries', y: [15], isTotal: false }, { x: 'Actual', y: [-95], isTotal: true }];

	assert.deepEqual(waterfallBars({ points }).map(({ from, to }) => [from, to]), [[null, -100], [-100, -110], [-110, -95], [null, -95]]);
	assert.deepEqual(waterfallAxis({ points }), { domain: [-110, -80], base: -80, isCut: true });
});

test('the axis of a waterfall starts at zero when its steps are as large as its totals', () => {
	const points = [{ x: 'Sales', y: [100], isTotal: true }, { x: 'Costs', y: [-70], isTotal: false }, { x: 'Profit', y: [30], isTotal: true }];

	assert.deepEqual(waterfallAxis({ points }), { domain: [0, 100], base: 0, isCut: false });
});
