import { useId, useRef, useState } from 'react';
import Accordion from '../common/Accordion.jsx';
import { FormActions } from '../common/FormButtons.jsx';
import DateField from '../common/fields/DateField.jsx';
import DateRangeField from '../common/fields/DateRangeField.jsx';
import NumberField from '../common/fields/NumberField.jsx';
import { useDictationField } from '../../hooks/useDictation.js';
import { MESSAGE_INPUT } from '../../utils/formFieldStyles.js';
import { addWords } from '../../utils/parsers.js';
import { answersText, CANCEL_ANSWER, isAnswered, NO_ANSWER, pickOption, writeOwnAnswer } from '../../utils/questions.js';
import DictatedTextField from './DictatedTextField.jsx';

const CHOICE = 'flex items-start gap-3 border border-line-1 px-3 py-2 transition-colors has-checked:border-accent/50';

function OwnAnswerField({ answerType, unit, dictation, ...field }) {
	switch (answerType) {
		case 'number': return <NumberField hint={unit} step="any" className={MESSAGE_INPUT} {...field} />;
		case 'date': return <DateField className={MESSAGE_INPUT} {...field} />;
		case 'date_range': return <DateRangeField className={MESSAGE_INPUT} {...field} />;
		default: return <DictatedTextField dictation={dictation} {...field} />;
	}
}

function Question({ question, options, multiple, answerType, unit, answer, dictation, onChange }) {
	const name = useId();
	const ownRef = useRef(null);
	const type = multiple ? 'checkbox' : 'radio';

	const toggleOwnAnswer = (writesOwn) => {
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
function QuestionForm({ questions, dictation, onAnswer }) {
	const [answers, setAnswers] = useState(() => questions.map(() => NO_ANSWER));
	const [current, setCurrent] = useState(0);
	const [collapsed, setCollapsed] = useState(false);
	const isLast = current === questions.length - 1;
	const ownAnswer = useDictationField(dictation, (words) => setAnswers((previous) => {
		const answer = previous[current];
		return previous.with(current, writeOwnAnswer(answer, addWords(answer.own ?? '', words), questions[current].multiple));
	}));

	return (
		<Accordion
			label="QUESTIONS"
			title={questions[current].question}
			collapsed={collapsed}
			onToggle={() => setCollapsed((isCollapsed) => !isCollapsed)}
			badge={questions.length > 1 && <span className="text-fg-3 text-[0.65rem]">{current + 1} of {questions.length}</span>}
		>
			<Question key={current} {...questions[current]} answer={answers[current]} dictation={ownAnswer} onChange={(answer) => setAnswers((previous) => previous.with(current, answer))} />
			<p className="text-fg-3 text-xs">You can also write your answer in the chat.</p>
			<div className="flex items-center justify-end gap-3">
				{current > 0 && <button type="button" onClick={() => setCurrent(current - 1)} disabled={ownAnswer.isActive} className="button-secondary text-[0.7rem]">BACK</button>}
				<FormActions
					saveLabel={isLast ? 'SUBMIT' : 'NEXT'}
					canSave={!ownAnswer.isActive && isAnswered(questions[current], answers[current])}
					onSave={() => (isLast ? onAnswer(answersText(questions, answers)) : setCurrent(current + 1))}
					onCancel={() => onAnswer(CANCEL_ANSWER)}
				/>
			</div>
		</Accordion>
	);
}

function QuestionButtons({ question, options, onAnswer }) {
	return (
		<div className="border border-line-1 p-4 space-y-3">
			<p className="text-fg-1 text-sm">{question}</p>
			<div className="flex flex-wrap items-center gap-3">
				{options.map(({ label, description }, index) => (
					<button
						key={label}
						type="button"
						onClick={() => onAnswer(label)}
						title={description}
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
export default function QuestionCard({ questions, hasButtons, dictation, disabled, onAnswer }) {
	return (
		<fieldset disabled={disabled} className="min-w-0">
			{hasButtons
				? <QuestionButtons {...questions[0]} onAnswer={onAnswer} />
				: <QuestionForm questions={questions} dictation={dictation} onAnswer={onAnswer} />}
		</fieldset>
	);
}
