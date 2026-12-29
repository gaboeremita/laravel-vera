import { highlighted } from '../../utils/highlight.js';

/** Code as it was written, colored when its `language` is given. A long line scrolls, or goes on in the next one when it `wraps`. */
export default function CodeBlock({ wraps = false, language = null, children }) {
	return (
		<pre className={`bg-bg-1 border border-line-1 text-[0.8em] p-3 my-2 font-mono [&>code]:border-0 [&>code]:bg-transparent [&>code]:p-0 ${language ? 'text-fg-1' : 'text-accent'} ${wraps ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto'}`}>
			{language ? <code dangerouslySetInnerHTML={{ __html: highlighted(children, language) }} /> : children}
		</pre>
	);
}
