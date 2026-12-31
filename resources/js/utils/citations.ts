import type { Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface ElementProperties {
	id?: string;
	href?: string;
	ariaLabel?: string;
	dataFootnoteRef?: boolean;
	dataFootnoteBackref?: string;
	dataFootnotes?: boolean;
}

/** What the plugins read of a node, both of the Markdown tree and of the HTML one. */
interface TreeNode {
	type: string;
	tagName?: string;
	value?: string;
	properties?: ElementProperties;
	children?: TreeNode[];
}

const MARK = /\[\^([a-z0-9-]+)\](?!:)/g;
const DESCRIPTION = /^\[\^([a-z0-9-]+)\]:/gm;
const PLACED_CHART = /^\[chart:([a-z0-9]+)\]$/;

const idsIn = (text: string, pattern: RegExp) => new Set(Array.from(text.matchAll(pattern), ([, id = '']) => id));

function* elementsIn(node: TreeNode): Generator<TreeNode> {
	for (const child of node.children ?? []) {
		if (child.type === 'element') yield child;
		yield* elementsIn(child);
	}
}

const isReturn = (node: TreeNode) => node.properties?.dataFootnoteBackref !== undefined;

const textOf = (node: TreeNode): string => (node.type === 'text' ? node.value ?? '' : (node.children ?? []).filter((child) => !isReturn(child)).map(textOf).join(''));

/** Names the elements that Markdown makes of citations, so each can have its own component. */
function nameCitations({ idPrefix }: { idPrefix: string }) {
	const sourcePrefix = `${idPrefix}fn-`;

	return (tree: TreeNode) => {
		const elements = [...elementsIn(tree)];
		const descriptions: Record<string, string> = {};
		for (const element of elements) {
			const { id } = element.properties ?? {};
			if (element.tagName !== 'li' || !id?.startsWith(sourcePrefix)) continue;
			descriptions[`#${id}`] = textOf(element).trim();
			Object.assign(element, { tagName: 'cited-source', properties: { id, sourceId: id.slice(sourcePrefix.length) } });
		}
		for (const element of elements) {
			const { id, href, ariaLabel, dataFootnoteRef, dataFootnotes } = element.properties ?? {};
			if (dataFootnoteRef) Object.assign(element, { tagName: 'citation-mark', properties: { id, href, description: descriptions[href ?? ''] } });
			if (isReturn(element)) Object.assign(element, { tagName: 'citation-return', properties: { href, ariaLabel } });
			if (dataFootnotes) Object.assign(element, { tagName: 'source-list', properties: {} });
			// Every message has one, and an id belongs to one element of the page.
			if (id === 'footnote-label') element.properties = {};
		}
	};
}

/** Names the paragraphs that place a chart. */
function nameCharts() {
	return (tree: TreeNode) => {
		for (const node of tree.children ?? []) {
			const [, chartId] = (node.type === 'paragraph' && node.children?.length === 1 && PLACED_CHART.exec(node.children[0]?.value ?? '')) || [];
			if (chartId) Object.assign(node, { data: { hName: 'placed-chart', hProperties: { chartId } }, children: [] });
		}
	};
}

/** How Markdown reads a text with citations and charts. The `idPrefix` keeps its links apart from those of other texts on the page. */
export function citationOptions(idPrefix: string): Options {
	return {
		remarkPlugins: [remarkGfm, nameCharts],
		rehypePlugins: [[nameCitations, { idPrefix }]],
		remarkRehypeOptions: { clobberPrefix: idPrefix, footnoteLabel: 'Based on', footnoteLabelProperties: {} },
	};
}

const idsWithoutDescription = (text: string) => {
	const described = idsIn(text, DESCRIPTION);
	return [...idsIn(text, MARK)].filter((id) => !described.has(id));
};

/** A text that is still being written, without the marks whose descriptions haven't come yet. */
export function withoutOpenMarks(text: string): string {
	const open = new Set(idsWithoutDescription(text));
	return text.replace(MARK, (mark, id: string) => (open.has(id) ? '' : mark));
}

/** The text with a description for each mark that has none, since Markdown shows a mark without one as it was written. */
export function withEveryDescription(text: string): string {
	const missing = idsWithoutDescription(text);
	return [text, ...missing.map((id) => `[^${id}]: No description was written for this source.`)].join('\n\n');
}
