import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOutline } from '../../resources/js/utils/reportOutline.js';

test('lists the sections of a report without headings inside code blocks', () => {
	const markdown = '# Sales review\n\n## **Summary**\n\n### Detail\n\n```sql\n## not a heading\n```\n\n## Regions ##';
	assert.deepEqual(reportOutline(markdown), { title: 'Sales review', sections: ['Summary', 'Regions'] });
});

test('a report without headings has no title or sections', () => {
	assert.deepEqual(reportOutline('Sales rose.'), { title: null, sections: [] });
});
