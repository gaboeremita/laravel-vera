import assert from 'node:assert/strict';
import test from 'node:test';
import { addWords, spokenWords } from '../../resources/js/utils/parsers.js';

test('a transcript of only sounds is nothing to send', () => {
	for (const noise of ['(water splashing)', '[Music]', '*coughs*', '♪ ♪', '(coughing) [metal clanking]', '  ']) {
		assert.equal(spokenWords(noise), '', noise);
	}
});

test('what the assistant hears is the words, without the sounds around them', () => {
	assert.equal(spokenWords('(coughing) Hey, come here'), 'Hey, come here');
	assert.equal(spokenWords('Are you there? [door closes]'), 'Are you there?');
	assert.equal(spokenWords('Swim to the edge'), 'Swim to the edge');
});

test('dictated words go after what is already written, one space apart', () => {
	assert.equal(addWords('', 'Raise the price'), 'Raise the price');
	assert.equal(addWords('Hello.', 'Raise the price'), 'Hello. Raise the price');
	assert.equal(addWords('Hello.\n', 'Raise the price'), 'Hello.\nRaise the price');
});
