import { FIELD_IN_BOX } from '../../utils/formFieldStyles.js';
import DictationProgress from './DictationProgress.jsx';

/**
 * Where the user writes a message, as tall as its text. Enter sends it and
 * Shift+Enter adds a line. A dictation takes its place until its words arrive.
 */
export default function MessageInput({ value, onChange, onSend, onEscape = null, dictation, ...textarea }) {
	if (dictation.isActive) return <DictationProgress dictation={dictation} />;

	const handleKeyDown = (event) => {
		if (event.key === 'Escape') onEscape?.(event);
		if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
		event.preventDefault();
		onSend();
	};

	return (
		<textarea
			rows={1}
			value={value}
			onChange={(event) => onChange(event.target.value)}
			onKeyDown={handleKeyDown}
			className={`field-sizing-content max-h-40 resize-none caret-accent placeholder:text-fg-3 custom-scrollbar ${FIELD_IN_BOX}`}
			{...textarea}
		/>
	);
}
