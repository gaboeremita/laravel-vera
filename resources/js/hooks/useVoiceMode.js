import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeSpeech } from '../utils/speech.js';

const VAD_ASSET_PATH = '/vendor/vad/';

/**
 * Voice mode: listens to the microphone, and hands `onWords` what the user
 * said each time they stop speaking. It stops when the chat closes.
 *
 * Reads MicVAD off window.vad (loaded via a <script> tag in welcome.blade.php)
 * rather than importing @ricky0123/vad-web directly — its onnxruntime-web
 * dependency is CJS/require-based and breaks under Vite's ESM pre-bundling.
 */
export function useVoiceMode({ assistantId, onWords, addToast }) {
	const [isListening, setIsListening] = useState(false);
	const [isSpeaking, setIsSpeaking] = useState(false);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const vadRef = useRef(null);
	// MicVAD keeps the callback it is started with, so it calls the latest one through this ref.
	const latest = useRef(null);

	const handleSpeech = async (audio) => {
		setIsSpeaking(false);
		setIsTranscribing(true);
		try {
			const recording = new Blob([window.vad.utils.encodeWAV(audio)], { type: 'audio/wav' });
			const words = await transcribeSpeech(assistantId, recording);
			if (words) latest.current.onWords(words);
		} catch (error) {
			addToast(error.message || 'Failed to transcribe audio', 'error');
		} finally {
			setIsTranscribing(false);
		}
	};

	useEffect(() => {
		latest.current = { handleSpeech, onWords };
	});

	const start = async () => {
		if (vadRef.current) return;
		try {
			if (!window.vad) throw new Error('Voice detection failed to load');
			vadRef.current = await window.vad.MicVAD.new({
				baseAssetPath: VAD_ASSET_PATH,
				onnxWASMBasePath: VAD_ASSET_PATH,
				onSpeechStart: () => setIsSpeaking(true),
				onVADMisfire: () => setIsSpeaking(false),
				onSpeechEnd: (audio) => void latest.current.handleSpeech(audio),
			});
			vadRef.current.start();
			setIsListening(true);
		} catch (error) {
			addToast(error.message || 'Microphone access denied', 'error');
		}
	};

	const stop = useCallback(() => {
		vadRef.current?.destroy();
		vadRef.current = null;
		setIsListening(false);
		setIsSpeaking(false);
	}, []);
	useEffect(() => stop, [stop]);

	return { isListening, isSpeaking, isTranscribing, toggle: isListening ? stop : start };
}
