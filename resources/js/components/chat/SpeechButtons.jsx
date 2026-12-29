import { AudioLines, Mic, Square } from 'lucide-react';
import IconButton from '../common/IconButton.jsx';

function withShortcut(label, shortcut) {
	return shortcut ? `${label} (${shortcut})` : label;
}

/** Turns voice mode on and off. `voice` is what useSpeechInput returns for it. */
export function VoiceModeButton({ voice, shortcut = null, ...button }) {
	return (
		<IconButton label={withShortcut(voice.isListening ? 'Stop voice mode' : 'Start voice mode', shortcut)} color={voice.isListening ? 'on' : 'plain'} onClick={voice.toggle} {...button}>
			<AudioLines size={16} className={voice.isSpeaking ? 'animate-pulse' : ''} />
		</IconButton>
	);
}

/** Starts and stops the dictation of a field. `dictation` is what useDictationField returns. */
export function DictationButton({ dictation, shortcut = null }) {
	return (
		<IconButton label={withShortcut(dictation.isActive ? 'Stop dictation' : 'Dictate', shortcut)} color={dictation.isActive ? 'on' : 'plain'} onClick={dictation.toggle} disabled={dictation.isTranscribing || dictation.isBlocked}>
			{dictation.isActive ? <Square size={12} fill="currentColor" /> : <Mic size={16} />}
		</IconButton>
	);
}
