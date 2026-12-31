import type { ReactNode } from 'react';
import { highlighted } from '../../utils/highlight.ts';

interface CodeBlockProps {
	wraps?: boolean;
	language?: string | null;
	children?: ReactNode;
}

/** Code as it was written, colored when its `language` is given. A long line scrolls, or goes on in the next one when it `wraps`. */
export default function CodeBlock({ wraps = false, language = null, children }: CodeBlockProps) {
	return (
		<pre className={`bg-bg-1 border border-line-1 text-[0.8em] p-3 my-2 font-mono [&>code]:border-0 [&>code]:bg-transparent [&>code]:p-0 ${language ? 'text-fg-1' : 'text-accent'} ${wraps ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto'}`}>
			{language && typeof children === 'string' ? <code dangerouslySetInnerHTML={{ __html: highlighted(children, language) }} /> : children}
		</pre>
	);
}
