import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';

hljs.registerLanguage('json', json);
hljs.registerLanguage('python', python);
hljs.registerLanguage('sql', sql);

/** The code as safe HTML, with a class on each part that has a color of its own. */
export function highlighted(code: string, language: string): string {
	return hljs.highlight(code, { language }).value;
}
