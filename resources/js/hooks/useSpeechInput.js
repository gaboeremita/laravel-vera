import { useDictation } from './useDictation.js';
import { useVoiceMode } from './useVoiceMode.js';

/**
 * The two ways of talking to an assistant, one at a time: `onSpoken` gets each
 * phrase said in voice mode, and the fields given `dictation` get what is
 * dictated into them. `onSwitch` runs when voice mode starts or stops and when a dictation starts.
 */
export function useSpeechInput({ assistantId, onSpoken, onSwitch = null, addToast }) {
	const voice = useVoiceMode({ assistantId, onWords: onSpoken, addToast });
	const dictation = useDictation({ assistantId, addToast });

	const toggleVoice = () => {
		onSwitch?.();
		dictation.stop();
		void voice.toggle();
	};
	const startDictation = (...field) => {
		onSwitch?.();
		voice.stop();
		return dictation.start(...field);
	};

	return { voice: { ...voice, toggle: toggleVoice }, dictation: { ...dictation, start: startDictation } };
}
