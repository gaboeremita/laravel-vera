import type { ComponentProps } from 'react';
import { AudioLines, Mic, Square } from 'lucide-react';
import type { FieldDictation } from '../../hooks/useDictation.ts';
import type { VoiceMode } from '../../hooks/useVoiceMode.ts';
import IconButton from '../common/IconButton.tsx';

interface VoiceModeButtonProps extends Omit<ComponentProps<typeof IconButton>, 'label' | 'color' | 'onClick'> {
	voice: VoiceMode;
	shortcut?: string | null;
}

function withShortcut(label: string, shortcut: string | null) {
	return shortcut ? `${label} (${shortcut})` : label;
}

/** Turns voice mode on and off. `voice` is what useSpeechInput returns for it. */
export function VoiceModeButton({ voice, shortcut = null, ...button }: VoiceModeButtonProps) {
	return (
		<IconButton label={withShortcut(voice.isListening ? 'Stop voice mode' : 'Start voice mode', shortcut)} color={voice.isListening ? 'on' : 'plain'} onClick={() => void voice.toggle()} {...button}>
			<AudioLines size={16} className={voice.isSpeaking ? 'animate-pulse' : ''} />
		</IconButton>
	);
}

/** Starts and stops the dictation of a field. `dictation` is what useDictationField returns. */
export function DictationButton({ dictation, shortcut = null }: { dictation: FieldDictation; shortcut?: string | null }) {
	return (
		<IconButton label={withShortcut(dictation.isActive ? 'Stop dictation' : 'Dictate', shortcut)} color={dictation.isActive ? 'on' : 'plain'} onClick={dictation.toggle} disabled={dictation.isTranscribing || dictation.isBlocked}>
			{dictation.isActive ? <Square size={12} fill="currentColor" /> : <Mic size={16} />}
		</IconButton>
	);
}
