import remarkGfm from 'remark-gfm';

const MARK = /\[\^([a-z0-9-]+)\](?!:)/g;
const DESCRIPTION = /^\[\^([a-z0-9-]+)\]:/gm;
const PLACED_CHART = /^\[chart:([a-z0-9]+)\]$/;

const idsIn = (text, pattern) => new Set(Array.from(text.matchAll(pattern), ([, id]) => id));

function* elementsIn(node) {
	for (const child of node.children ?? []) {
		if (child.type === 'element') yield child;
		yield* elementsIn(child);
	}
}

const isReturn = (node) => node.properties?.dataFootnoteBackref !== undefined;

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).filter((child) => !isReturn(child)).map(textOf).join(''));

/** Names the elements that Markdown makes of citations, so each can have its own component. */
function nameCitations({ idPrefix }) {
	const sourcePrefix = `${idPrefix}fn-`;

	return (tree) => {
		const elements = [...elementsIn(tree)];
		const descriptions = {};
		for (const element of elements) {
			const { id } = element.properties;
			if (element.tagName !== 'li' || !id?.startsWith(sourcePrefix)) continue;
			descriptions[`#${id}`] = textOf(element).trim();
			Object.assign(element, { tagName: 'cited-source', properties: { id, sourceId: id.slice(sourcePrefix.length) } });
		}
		for (const element of elements) {
			const { id, href, ariaLabel, dataFootnoteRef, dataFootnotes } = element.properties;
			if (dataFootnoteRef) Object.assign(element, { tagName: 'citation-mark', properties: { id, href, description: descriptions[href] } });
			if (isReturn(element)) Object.assign(element, { tagName: 'citation-return', properties: { href, ariaLabel } });
			if (dataFootnotes) Object.assign(element, { tagName: 'source-list', properties: {} });
			// Every message has one, and an id belongs to one element of the page.
			if (id === 'footnote-label') element.properties = {};
		}
	};
}

/** Names the paragraphs that place a chart. */
function nameCharts() {
	return (tree) => {
		for (const node of tree.children) {
			const [, chartId] = (node.type === 'paragraph' && node.children.length === 1 && PLACED_CHART.exec(node.children[0].value)) || [];
			if (chartId) Object.assign(node, { data: { hName: 'placed-chart', hProperties: { chartId } }, children: [] });
		}
	};
}

/** How Markdown reads a text with citations and charts. The `idPrefix` keeps its links apart from those of other texts on the page. */
export function citationOptions(idPrefix) {
	return {
		remarkPlugins: [remarkGfm, nameCharts],
		rehypePlugins: [[nameCitations, { idPrefix }]],
		remarkRehypeOptions: { clobberPrefix: idPrefix, footnoteLabel: 'Based on', footnoteLabelProperties: {} },
	};
}

const idsWithoutDescription = (text) => {
	const described = idsIn(text, DESCRIPTION);
	return [...idsIn(text, MARK)].filter((id) => !described.has(id));
};

/** A text that is still being written, without the marks whose descriptions haven't come yet. */
export function withoutOpenMarks(text) {
	const open = new Set(idsWithoutDescription(text));
	return text.replace(MARK, (mark, id) => (open.has(id) ? '' : mark));
}

/** The text with a description for each mark that has none, since Markdown shows a mark without one as it was written. */
export function withEveryDescription(text) {
	const missing = idsWithoutDescription(text);
	return [text, ...missing.map((id) => `[^${id}]: No description was written for this source.`)].join('\n\n');
}

/** The table a source holds, or null when it holds something else. */
export function tableIn(content) {
	try {
		const { columns, rows } = JSON.parse(content);
		return Array.isArray(columns) && Array.isArray(rows) ? { columns, rows } : null;
	} catch {
		return null;
	}
}
