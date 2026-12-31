import { useId, useRef, useState } from 'react';
import type { Ref } from 'react';
import Accordion from '../common/Accordion.tsx';
import { FormActions } from '../common/FormButtons.tsx';
import DateField from '../common/fields/DateField.tsx';
import DateRangeField from '../common/fields/DateRangeField.tsx';
import NumberField from '../common/fields/NumberField.tsx';
import { useDictationField } from '../../hooks/useDictation.ts';
import type { Dictation, FieldDictation } from '../../hooks/useDictation.ts';
import { MESSAGE_INPUT } from '../../utils/formFieldStyles.ts';
import { addWords } from '../../utils/parsers.ts';
import { answersText, CANCEL_ANSWER, isAnswered, NO_ANSWER, pickOption, writeOwnAnswer } from '../../utils/questions.ts';
import type { Answer, OwnAnswer, Question as AskedQuestion } from '../../utils/questions.ts';
import DictatedTextField from './DictatedTextField.tsx';

interface OwnAnswerFieldProps extends Pick<AskedQuestion, 'answerType' | 'unit'> {
	ref: Ref<HTMLInputElement>;
	label: string;
	dictation: FieldDictation;
	value: OwnAnswer;
	onChange: (own: OwnAnswer) => void;
}

interface QuestionProps extends AskedQuestion {
	answer: Answer;
	dictation: FieldDictation;
	onChange: (answer: Answer) => void;
}

interface QuestionFormProps {
	questions: AskedQuestion[];
	dictation: Dictation;
	onAnswer: (text: string) => void;
}

interface QuestionButtonsProps extends Pick<AskedQuestion, 'question' | 'options'> {
	onAnswer: (text: string) => void;
}

interface QuestionCardProps extends QuestionFormProps {
	hasButtons: boolean;
	disabled: boolean;
}

const CHOICE = 'flex items-start gap-3 border border-line-1 px-3 py-2 transition-colors has-checked:border-accent/50';

function OwnAnswerField({ answerType, unit, dictation, value, ...field }: OwnAnswerFieldProps) {
	const text = typeof value === 'string' ? value : null;

	switch (answerType) {
		case 'number': return <NumberField hint={unit} step="any" className={MESSAGE_INPUT} value={typeof value === 'number' ? value : null} {...field} />;
		case 'date': return <DateField className={MESSAGE_INPUT} value={text} {...field} />;
		case 'date_range': return <DateRangeField className={MESSAGE_INPUT} value={typeof value === 'object' ? value : null} {...field} />;
		case 'text':
		default: return <DictatedTextField dictation={dictation} value={text} {...field} />;
	}
}

function Question({ question, options, multiple, answerType, unit, answer, dictation, onChange }: QuestionProps) {
	const name = useId();
	const ownRef = useRef<HTMLInputElement>(null);
	const type = multiple ? 'checkbox' : 'radio';

	const toggleOwnAnswer = (writesOwn: boolean) => {
		onChange(writesOwn ? writeOwnAnswer(answer, answer.own, multiple) : { ...answer, writesOwn });
		if (writesOwn) ownRef.current?.focus();
	};

	const ownAnswer = (
		<OwnAnswerField
			ref={ownRef}
			label={options.length > 0 ? 'Your own answer' : 'Your answer'}
			answerType={answerType}
			unit={unit}
			dictation={dictation}
			value={answer.own}
			onChange={(own) => onChange(writeOwnAnswer(answer, own, multiple))}
		/>
	);

	return (
		<div role="group" aria-labelledby={`${name}-question`} className="space-y-2">
			<p id={`${name}-question`} className="text-fg-1 text-sm">{question}</p>
			{options.map(({ label, description }) => (
				<label key={label} className={`${CHOICE} cursor-pointer hover:bg-bg-1`}>
					<input type={type} name={name} checked={answer.picked.includes(label)} onChange={() => onChange(pickOption(answer, label, multiple))} className="accent-accent mt-1" />
					<span className="text-sm text-fg-1">
						{label}
						{description && <span className="block text-fg-3 text-xs">{description}</span>}
					</span>
				</label>
			))}
			{options.length > 0 ? (
				<div className={CHOICE}>
					<input type={type} name={name} aria-label="Write your own answer" checked={answer.writesOwn} onChange={(event) => toggleOwnAnswer(event.target.checked)} className="accent-accent mt-1" />
					<div className="flex-1">{ownAnswer}</div>
				</div>
			) : ownAnswer}
		</div>
	);
}

/** Goes through the questions one at a time, and sends the answers together after the last. */
function QuestionForm({ questions, dictation, onAnswer }: QuestionFormProps) {
	const [answers, setAnswers] = useState(() => questions.map(() => NO_ANSWER));
	const [current, setCurrent] = useState(0);
	const [collapsed, setCollapsed] = useState(false);
	const question = questions[current];
	const currentAnswer = answers[current] ?? NO_ANSWER;
	const isLast = current === questions.length - 1;
	const ownAnswer = useDictationField(dictation, (words) => setAnswers((previous) => {
		const answer = previous[current] ?? NO_ANSWER;
		return previous.with(current, writeOwnAnswer(answer, addWords(typeof answer.own === 'string' ? answer.own : '', words), question?.multiple ?? false));
	}));

	if (!question) return null;

	return (
		<Accordion
			label="QUESTIONS"
			title={question.question}
			collapsed={collapsed}
			onToggle={() => setCollapsed((isCollapsed) => !isCollapsed)}
			badge={questions.length > 1 && <span className="text-fg-3 text-[0.65rem]">{current + 1} of {questions.length}</span>}
		>
			<Question key={current} {...question} answer={currentAnswer} dictation={ownAnswer} onChange={(answer) => setAnswers((previous) => previous.with(current, answer))} />
			<p className="text-fg-3 text-xs">You can also write your answer in the chat.</p>
			<div className="flex items-center justify-end gap-3">
				{current > 0 && <button type="button" onClick={() => setCurrent(current - 1)} disabled={ownAnswer.isActive} className="button-secondary text-[0.7rem]">BACK</button>}
				<FormActions
					saveLabel={isLast ? 'SUBMIT' : 'NEXT'}
					canSave={!ownAnswer.isActive && isAnswered(question, currentAnswer)}
					onSave={() => (isLast ? onAnswer(answersText(questions, answers)) : setCurrent(current + 1))}
					onCancel={() => onAnswer(CANCEL_ANSWER)}
				/>
			</div>
		</Accordion>
	);
}

function QuestionButtons({ question, options, onAnswer }: QuestionButtonsProps) {
	return (
		<div className="border border-line-1 p-4 space-y-3">
			<p className="text-fg-1 text-sm">{question}</p>
			<div className="flex flex-wrap items-center gap-3">
				{options.map(({ label, description }, index) => (
					<button
						key={label}
						type="button"
						onClick={() => onAnswer(label)}
						title={description ?? undefined}
						className={`text-[0.7rem] ${index === 0 ? 'button-primary' : 'button-secondary'}`}
					>
						{label}
					</button>
				))}
			</div>
		</div>
	);
}

/**
 * What the assistant asks the user, as askedQuestions reads it. `onAnswer(text)`
 * gets what the user says back, and `dictation` is what useSpeechInput returns for it.
 */
export default function QuestionCard({ questions, hasButtons, dictation, disabled, onAnswer }: QuestionCardProps) {
	const [first] = questions;

	return (
		<fieldset disabled={disabled} className="min-w-0">
			{hasButtons && first
				? <QuestionButtons {...first} onAnswer={onAnswer} />
				: <QuestionForm questions={questions} dictation={dictation} onAnswer={onAnswer} />}
		</fieldset>
	);
}
