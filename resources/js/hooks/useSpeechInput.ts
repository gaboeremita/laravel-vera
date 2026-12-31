import { useDictation } from './useDictation.ts';
import type { Dictation } from './useDictation.ts';
import type { AddToast } from './useToast.ts';
import { useVoiceMode } from './useVoiceMode.ts';
import type { VoiceMode } from './useVoiceMode.ts';

interface SpeechInputOptions {
	assistantId: number | string;
	onSpoken: (words: string) => void;
	onSwitch?: (() => void) | null;
	addToast: AddToast;
}

interface SpeechInput {
	voice: VoiceMode;
	dictation: Dictation;
}

/**
 * The two ways of talking to an assistant, one at a time: `onSpoken` gets each
 * phrase said in voice mode, and the fields given `dictation` get what is
 * dictated into them. `onSwitch` runs when voice mode starts or stops and when a dictation starts.
 */
export function useSpeechInput({ assistantId, onSpoken, onSwitch = null, addToast }: SpeechInputOptions): SpeechInput {
	const voice = useVoiceMode({ assistantId, onWords: onSpoken, addToast });
	const dictation = useDictation({ assistantId, addToast });

	const toggleVoice = () => {
		onSwitch?.();
		dictation.stop();
		void voice.toggle();
	};
	const startDictation = (...field: Parameters<Dictation['start']>) => {
		onSwitch?.();
		voice.stop();
		return dictation.start(...field);
	};

	return { voice: { ...voice, toggle: toggleVoice }, dictation: { ...dictation, start: startDictation } };
}
