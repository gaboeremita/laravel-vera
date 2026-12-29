import { dateInWords, isBackwards, NO_PERIOD } from './dates.js';

export const CANCEL_ANSWER = 'Cancel this, please.';

function askUserResult(message) {
	return message?.toolCalls?.findLast(({ name, result }) => name === 'ask_user' && result)?.result ?? null;
}

/** The questions a reply ends with, or null when it asks none. One press answers the one that decides the next step. */
export function askedQuestions(message) {
	const result = askUserResult(message);
	if (!result) return null;
	const { questions, isNextStep } = result;
	return { questions, hasButtons: isNextStep && questions.length === 1 && !questions[0].multiple };
}

/** The reply without the questions at its end, for when a card shows them. */
export function withoutQuestions(message) {
	const { questionsText } = askUserResult(message);
	const content = message.content.trimEnd();
	return content.endsWith(questionsText) ? { ...message, content: content.slice(0, -questionsText.length).trimEnd() } : message;
}

/** An answer is the labels picked and the user's own answer, as its field gives it. That one counts while they are writing it. */
export const NO_ANSWER = { picked: [], writesOwn: false, own: null };

/** Picks or unpicks an option. The only answer to a question replaces the others. */
export function pickOption(answer, label, multiple) {
	if (!multiple) return { ...answer, picked: [label], writesOwn: false };
	const { picked } = answer;
	return { ...answer, picked: picked.includes(label) ? picked.filter((other) => other !== label) : [...picked, label] };
}

export function writeOwnAnswer({ picked }, own, multiple) {
	return { picked: multiple ? picked : [], writesOwn: true, own };
}

function periodText(period) {
	const { start, end } = period ?? NO_PERIOD;
	return start === '' || end === '' || isBackwards({ start, end }) ? '' : `${dateInWords(start)} to ${dateInWords(end)}`;
}

/** The user's own answer in words, or an empty string while it is incomplete. */
function ownAnswerText({ answerType, unit }, own) {
	switch (answerType) {
		case 'number': return own === null ? '' : `${own}${unit ? ` ${unit}` : ''}`;
		case 'date': return own ? dateInWords(own) : '';
		case 'date_range': return periodText(own);
		default: return own?.trim() ?? '';
	}
}

export function isAnswered(question, { picked, writesOwn, own }) {
	return writesOwn ? ownAnswerText(question, own) !== '' : picked.length > 0;
}

/** What the user says with their answers: each question, and their answer under it. */
export function answersText(questions, answers) {
	return questions.map((question, index) => {
		const { picked, writesOwn, own } = answers[index];
		const labels = question.options.map(({ label }) => label).filter((label) => picked.includes(label));
		return `${question.question}\n${[...labels, ...(writesOwn ? [ownAnswerText(question, own)] : [])].join(', ')}`;
	}).join('\n\n');
}
