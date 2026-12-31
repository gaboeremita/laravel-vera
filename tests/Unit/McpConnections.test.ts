import assert from 'node:assert/strict';
import test from 'node:test';
import { movesToAnotherHost } from '../../resources/js/utils/mcpConnections.ts';

test('a saved server moves only when its scheme, host or port changes', () => {
	const moves = (url: string, savedUrl: string | undefined = 'http://localhost:3000/mcp') => movesToAnotherHost({ savedUrl, url });

	assert.equal(moves('http://localhost:3000/v2'), false);
	assert.equal(moves('http://localhost:3001/mcp'), true);
	assert.equal(moves('https://localhost:3000/mcp'), true);
	assert.equal(moves('http://local'), true);
	assert.equal(moves('http'), false);
	assert.equal(moves('http://localhost:3000/mcp', undefined), false);
});
