import { isValidElement } from 'react';
import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Components, Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import CodeBlock from './CodeBlock.tsx';
import { Table, TableCell, TableHead, TableHeader } from './Table.tsx';

function containsBlockElement(node: ReactNode): boolean {
	if (Array.isArray(node)) {
		return (node as ReactNode[]).some(containsBlockElement);
	}

	if (!isValidElement<{ children?: ReactNode }>(node)) {
		return false;
	}

	if (node.type === 'pre' || node.type === 'div') {
		return true;
	}

	return containsBlockElement(node.props.children);
}

const COMPONENTS: Components = {
	p: ({ children }) => {
		return containsBlockElement(children)
			? <div className="mb-2 last:mb-0">{children}</div>
			: <p className="mb-2 last:mb-0">{children}</p>;
	},
	h1: ({ children }) => <h1 className="text-accent font-bold text-base tracking-[0.05em] mt-3 mb-1">{children}</h1>,
	h2: ({ children }) => <h2 className="text-accent font-bold text-sm tracking-[0.05em] mt-3 mb-1">{children}</h2>,
	h3: ({ children }) => <h3 className="text-accent-3 font-bold text-sm mt-2 mb-1">{children}</h3>,
	strong: ({ children }) => <strong className="font-bold text-fg-1">{children}</strong>,
	em: ({ children }) => <em className="italic text-fg-2">{children}</em>,
	// A fenced block is a `code` inside a `pre`; inline code has no `pre`.
	code: ({ children }) => (
		<code className="bg-bg-1 border border-line-1 text-accent text-[0.8em] px-1 py-0.5 rounded font-mono">
			{children}
		</code>
	),
	pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
	ul: ({ children }) => <ul className="list-disc list-inside space-y-0.5 my-1 text-fg-1">{children}</ul>,
	ol: ({ children }) => <ol className="list-decimal list-inside space-y-0.5 my-1 text-fg-1">{children}</ol>,
	li: ({ children }) => <li className="text-fg-1">{children}</li>,
	blockquote: ({ children }) => (
		<blockquote className="border-l-2 border-accent/50 pl-3 my-2 text-fg-2 italic">{children}</blockquote>
	),
	table: ({ children }) => <Table>{children}</Table>,
	thead: ({ children }) => <TableHead>{children}</TableHead>,
	th: ({ children }) => <TableHeader>{children}</TableHeader>,
	td: ({ children }) => <TableCell>{children}</TableCell>,
	hr: () => <hr className="border-t border-line-1 my-3" />,
	a: ({ href, children }) => (
		<a href={href} className="text-accent underline hover:text-accent/70 transition-colors" target="_blank" rel="noreferrer">
			{children}
		</a>
	),
};

/** Markdown text, formatted. A text with elements of its own brings their `components` and the plugins that make them. */
export default function Markdown({ components, remarkPlugins = [remarkGfm], children, ...options }: Options) {
	return <ReactMarkdown remarkPlugins={remarkPlugins} components={{ ...COMPONENTS, ...components }} {...options}>{children}</ReactMarkdown>;
}
