import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersText, askedQuestions, isAnswered, NO_ANSWER, pickOption, withoutQuestions, writeOwnAnswer } from '../../resources/js/utils/questions.ts';
import { fromPartial } from './fromPartial.ts';
import type { ChatMessage } from '../../resources/js/types/chat.ts';
import type { Answer, OwnAnswer, Question } from '../../resources/js/utils/questions.ts';

const ask = (question: string, labels: string[], rest: Partial<Question> = {}): Question => ({ question, options: labels.map((label) => ({ label, description: null })), answerType: 'text', unit: null, multiple: false, ...rest });

test('a card shows the questions of a reply in place of their text', () => {
	const questions = [ask('Which style?', ['Toon'])];
	const message = fromPartial<ChatMessage>({ content: 'A cat it is.\n\nWhich style?', toolCalls: [{ name: 'ask_user', result: null, error: 'No options' }, { name: 'ask_user', result: { questions, questionsText: 'Which style?', isNextStep: false } }] });
	assert.deepEqual(askedQuestions(message)?.questions, questions);
	assert.equal(withoutQuestions(message).content, 'A cat it is.');
	assert.equal(askedQuestions({ toolCalls: null }), null);
	assert.equal(askedQuestions(undefined), null);
});

test('one single-choice question about the next step is answered by a button', () => {
	const hasButtons = (questions: Question[], isNextStep: boolean) => askedQuestions({ toolCalls: [{ name: 'ask_user', result: { questions, questionsText: '', isNextStep } }] })?.hasButtons;
	assert.equal(hasButtons([ask('Go?', ['Yes', 'No'])], true), true);
	assert.equal(hasButtons([ask('Go?', ['Yes', 'No'])], false), false);
	assert.equal(hasButtons([ask('Go?', ['Yes'], { multiple: true })], true), false);
	assert.equal(hasButtons([ask('Go?', ['Yes']), ask('When?', ['Now'])], true), false);
});

test('one answer replaces the other, unless the question takes several', () => {
	assert.deepEqual(pickOption(writeOwnAnswer(NO_ANSWER, 'PS1', false), 'Toon', false), { picked: ['Toon'], writesOwn: false, own: 'PS1' });
	assert.deepEqual(writeOwnAnswer(pickOption(NO_ANSWER, 'Toon', false), 'PS1', false), { picked: [], writesOwn: true, own: 'PS1' });
	assert.deepEqual(writeOwnAnswer(pickOption(NO_ANSWER, 'Toon', true), 'PS1', true), { picked: ['Toon'], writesOwn: true, own: 'PS1' });
	assert.deepEqual(pickOption(pickOption(NO_ANSWER, 'Toon', true), 'Toon', true), NO_ANSWER);
});

test('a question is answered by an option or by a complete answer of the user', () => {
	const own = (answerType: Question['answerType'], value: OwnAnswer) => isAnswered(ask('?', ['A', 'B'], { answerType }), writeOwnAnswer(NO_ANSWER, value, false));
	assert.equal(isAnswered(ask('?', ['A', 'B']), NO_ANSWER), false);
	assert.equal(isAnswered(ask('?', ['A', 'B']), pickOption(NO_ANSWER, 'A', false)), true);
	assert.equal(own('text', null), false);
	assert.equal(own('text', ' '), false);
	assert.equal(own('number', null), false);
	assert.equal(own('number', 0), true);
	assert.equal(own('date', ''), false);
	assert.equal(own('date_range', null), false);
	assert.equal(own('date_range', { start: '2027-01-01', end: '' }), false);
	assert.equal(own('date_range', { start: '2027-01-02', end: '2027-01-01' }), false);
	assert.equal(own('date_range', { start: '2027-01-01', end: '2027-01-01' }), true);
});

test('the answers go next to their questions, in words', () => {
	const questions = [
		ask('Which style?', ['Toon', 'Low-poly'], { multiple: true, answerType: 'text' }),
		ask('How much?', ['10%', '20%'], { answerType: 'number', unit: '%' }),
		ask('Until when?', ['Today', 'Tomorrow'], { answerType: 'date' }),
		ask('Which period?', ['January', 'February'], { answerType: 'date_range' }),
		ask('Which color?', ['Calico', 'Black']),
	];
	const answers: Answer[] = [
		{ picked: ['Low-poly', 'Toon'], writesOwn: true, own: ' PS1 ' },
		{ picked: [], writesOwn: true, own: 12.5 },
		{ picked: [], writesOwn: true, own: '2027-01-31' },
		{ picked: [], writesOwn: true, own: { start: '2027-01-01', end: '2027-03-31' } },
		{ picked: ['Calico'], writesOwn: false, own: 'Grey' },
	];
	assert.equal(answersText(questions, answers), [
		'Which style?\nToon, Low-poly, PS1',
		'How much?\n12.5 %',
		'Until when?\n31 January 2027',
		'Which period?\n1 January 2027 to 31 March 2027',
		'Which color?\nCalico',
	].join('\n\n'));
});
