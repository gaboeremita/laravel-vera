/** Code as it was written. A long line scrolls, or goes on in the next one when it `wraps`. */
export default function CodeBlock({ wraps = false, children }) {
	return (
		<pre className={`bg-bg-1 border border-line-1 text-accent text-[0.8em] p-3 my-2 font-mono [&>code]:border-0 [&>code]:bg-transparent [&>code]:p-0 ${wraps ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto'}`}>
			{children}
		</pre>
	);
}
