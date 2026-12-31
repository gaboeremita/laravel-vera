import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { onOwnLines } from '../../resources/js/utils/charts.ts';
import { citationOptions, withEveryDescription } from '../../resources/js/utils/citations.ts';
import type { ReactNode } from 'react';

interface GivenProps {
	node?: unknown;
	children?: ReactNode;
	number?: ReactNode;
	id?: string;
	href?: string;
	description?: string;
	sourceId?: string;
	chartId?: string;
}

/** Renders a text the way the chat does and collects the props each citation and chart gets. */
function render(text: string, idPrefix = 'one-') {
	const given = { 'citation-mark': [] as GivenProps[], 'cited-source': [] as GivenProps[], 'citation-return': [] as GivenProps[], 'placed-chart': [] as GivenProps[] };
	const components = Object.fromEntries(Object.entries(given).map(([name, found]) => [name, ({ children, ...props }: GivenProps) => {
		delete props.node;
		found.push({ ...props, ...(name === 'citation-mark' && { number: children }) });
		return createElement('span', null, children);
	}]));
	const html = renderToStaticMarkup(createElement(ReactMarkdown, { ...citationOptions(idPrefix), components }, withEveryDescription(onOwnLines(text))));
	return { ...given, html };
}

const REPORT = 'Sales fell.[^abc123] Costs rose.[^entry-12-ab12][^abc123]\n\n[chart:def456]\n\n| Area |\n|---|\n| North[^abc123] |\n\n[^abc123]: The **sales** table, May 2026.\n[^entry-12-ab12]: The rules.';

test('each mark leads to its source and says what it is, around the charts and inside tables', () => {
	const { html, ...given } = render(REPORT);

	assert.deepEqual(given['citation-mark'].map(({ number, href, description }) => [number, href, description]), [
		['1', '#one-fn-abc123', 'The sales table, May 2026.'],
		['2', '#one-fn-entry-12-ab12', 'The rules.'],
		['1', '#one-fn-abc123', 'The sales table, May 2026.'],
		['1', '#one-fn-abc123', 'The sales table, May 2026.'],
	]);
	assert.deepEqual(given['cited-source'], [{ id: 'one-fn-abc123', sourceId: 'abc123' }, { id: 'one-fn-entry-12-ab12', sourceId: 'entry-12-ab12' }]);
	assert.deepEqual(given['placed-chart'], [{ chartId: 'def456' }]);
	assert.equal(html.match(/Based on/g)?.length, 1);
});

test('texts on the same page share no ids', () => {
	const idsOf = (idPrefix: string) => {
		const given = render(REPORT, idPrefix);
		return [...given['citation-mark'], ...given['cited-source']].map(({ id }) => id).concat(Array.from(given.html.matchAll(/ id="([^"]+)"/g), ([, id]) => id));
	};
	const [first, second] = [idsOf('one-'), idsOf('two-')];

	assert.equal(new Set([...first, ...second]).size, first.length + second.length);
});

test('a mark without a description still leads to its source', () => {
	const given = render('Sales fell.[^abc123]');

	assert.equal(given['cited-source'][0]?.sourceId, 'abc123');
	assert.equal(given['citation-mark'][0]?.description, 'No description was written for this source.');
});

test('a text without marks has no list of sources', () => {
	assert.equal(render('Use `[^a-z]` to leave out letters.').html, '<p>Use <code>[^a-z]</code> to leave out letters.</p>');
});

test('preserves a quotation and links its mark to the same source as the surrounding prose', () => {
	const given = render('The policy applies.[^p]\n\n> Keep [Policy: exact wording] intact.[^p]\n\n[^p]: Policy, section 2.', 'report-');

	assert.match(given.html, /<blockquote>\s*<p>Keep \[Policy: exact wording\] intact\./);
	assert.deepEqual(given['citation-mark'].map(({ href, number }) => [href, number]), [
		['#report-fn-p', '1'], ['#report-fn-p', '1'],
	]);
	assert.equal(given['cited-source'].length, 1);
});
