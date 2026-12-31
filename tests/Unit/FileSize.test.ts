import assert from 'node:assert/strict';
import test from 'node:test';
import { fileSize } from '../../resources/js/utils/fileSize.ts';

test('shows a size in its largest unit', () => {
	assert.deepEqual([0, 512, 1024, 12595, 5 * 1024 ** 2].map(fileSize), ['0 B', '512 B', '1 KB', '12.3 KB', '5 MB']);
});
