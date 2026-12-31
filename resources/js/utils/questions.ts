import type { ChatMessage } from '../types/chat.ts';
import { dateInWords, isBackwards } from './dates.ts';
import type { Period } from './dates.ts';

type AnswerType = 'text' | 'number' | 'date' | 'date_range';

export interface Question {
	question: string;
	answerType: AnswerType;
	unit: string | null;
	options: { label: string; description: string | null }[];
	multiple: boolean;
}

interface AskedByTool {
	questions: Question[];
	questionsText: string;
	isNextStep: boolean;
}

export type OwnAnswer = string | number | Period | null;

/** The labels picked and the user's own answer, as its field gives it. That one counts while they are writing it. */
export interface Answer {
	picked: string[];
	writesOwn: boolean;
	own: OwnAnswer;
}

export const CANCEL_ANSWER = 'Cancel this, please.';

function askUserResult(message: Pick<ChatMessage, 'toolCalls'> | undefined) {
	const call = message?.toolCalls?.findLast(({ name, result }) => name === 'ask_user' && result);
	return (call?.result ?? null) as AskedByTool | null;
}

/** The questions a reply ends with, or null when it asks none. One press answers the one that decides the next step. */
export function askedQuestions(message: Pick<ChatMessage, 'toolCalls'> | undefined): { questions: Question[]; hasButtons: boolean } | null {
	const result = askUserResult(message);
	if (!result) return null;
	const { questions, isNextStep } = result;
	return { questions, hasButtons: isNextStep && questions.length === 1 && !questions[0]?.multiple };
}

/** The reply without the questions at its end, for when a card shows them. */
export function withoutQuestions(message: ChatMessage): ChatMessage {
	const result = askUserResult(message);
	if (!result) return message;
	const { questionsText } = result;
	const content = message.content.trimEnd();
	return content.endsWith(questionsText) ? { ...message, content: content.slice(0, -questionsText.length).trimEnd() } : message;
}

export const NO_ANSWER: Answer = { picked: [], writesOwn: false, own: null };

/** Picks or unpicks an option. The only answer to a question replaces the others. */
export function pickOption(answer: Answer, label: string, multiple: boolean): Answer {
	if (!multiple) return { ...answer, picked: [label], writesOwn: false };
	const { picked } = answer;
	return { ...answer, picked: picked.includes(label) ? picked.filter((other) => other !== label) : [...picked, label] };
}

export function writeOwnAnswer({ picked }: Pick<Answer, 'picked'>, own: OwnAnswer, multiple: boolean): Answer {
	return { picked: multiple ? picked : [], writesOwn: true, own };
}

function periodText({ start, end }: Period) {
	return start === '' || end === '' || isBackwards({ start, end }) ? '' : `${dateInWords(start)} to ${dateInWords(end)}`;
}

/** The user's own answer in words, or an empty string while it is incomplete. */
function ownAnswerText({ answerType, unit }: Question, own: OwnAnswer): string {
	switch (answerType) {
		case 'number': return typeof own === 'number' ? `${own}${unit ? ` ${unit}` : ''}` : '';
		case 'date': return typeof own === 'string' && own ? dateInWords(own) : '';
		case 'date_range': return own !== null && typeof own === 'object' ? periodText(own) : '';
		case 'text':
		default: return typeof own === 'string' ? own.trim() : '';
	}
}

export function isAnswered(question: Question, { picked, writesOwn, own }: Answer): boolean {
	return writesOwn ? ownAnswerText(question, own) !== '' : picked.length > 0;
}

/** What the user says with their answers: each question, and their answer under it. */
export function answersText(questions: Question[], answers: Answer[]): string {
	return questions.map((question, index) => {
		const { picked, writesOwn, own } = answers[index] ?? NO_ANSWER;
		const labels = question.options.map(({ label }) => label).filter((label) => picked.includes(label));
		return `${question.question}\n${[...labels, ...(writesOwn ? [ownAnswerText(question, own)] : [])].join(', ')}`;
	}).join('\n\n');
}
