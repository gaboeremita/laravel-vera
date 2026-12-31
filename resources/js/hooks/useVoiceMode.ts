import { useCallback, useEffect, useRef, useState } from 'react';
import type * as VoiceDetection from '@ricky0123/vad-web';
import { failureReason } from '../utils/failureReason.ts';
import { transcribeSpeech } from '../utils/speech.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

declare global {
	interface Window {
		vad?: typeof VoiceDetection;
	}
}

interface VoiceModeOptions {
	assistantId: number | string;
	onWords: (words: string) => void;
}

export interface VoiceMode {
	isListening: boolean;
	isSpeaking: boolean;
	isTranscribing: boolean;
	stop: () => void;
	toggle: () => void | Promise<void>;
}

interface ListeningSession {
	detector: VoiceDetection.MicVAD | null;
}

interface LatestCallbacks {
	handleSpeech: (audio: Float32Array) => void;
	onWords: (words: string) => void;
}

const VAD_ASSET_PATH = '/vendor/vad/';

function voiceDetection() {
	if (!window.vad) throw new Error('Voice detection failed to load');
	return window.vad;
}

/**
 * Voice mode: listens to the microphone, and hands `onWords` what the user
 * said each time they stop speaking. It stops when the chat closes.
 *
 * Reads MicVAD off window.vad (loaded via a <script> tag in welcome.blade.php)
 * rather than importing @ricky0123/vad-web directly — its onnxruntime-web
 * dependency is CJS/require-based and breaks under Vite's ESM pre-bundling.
 */
export function useVoiceMode({ assistantId, onWords }: VoiceModeOptions): VoiceMode {
	const dispatch = useAppDispatch();
	const [isListening, setIsListening] = useState(false);
	const [isSpeaking, setIsSpeaking] = useState(false);
	const [waitingPhrases, setWaitingPhrases] = useState(0);
	const sessionRef = useRef<ListeningSession>(null);
	const transcriptions = useRef(Promise.resolve());
	// MicVAD keeps the callback it is started with, so it calls the latest one through this ref.
	const latest = useRef<LatestCallbacks>(null);

	const transcribe = async (audio: Float32Array) => {
		try {
			const recording = new Blob([voiceDetection().utils.encodeWAV(audio)], { type: 'audio/wav' });
			const words = await transcribeSpeech(assistantId, recording);
			if (words) latest.current?.onWords(words);
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Failed to transcribe audio'), 'error'));
		} finally {
			setWaitingPhrases((count) => count - 1);
		}
	};
	// One at a time, so a short phrase never overtakes the long one before it.
	const handleSpeech = (audio: Float32Array) => {
		setIsSpeaking(false);
		setWaitingPhrases((count) => count + 1);
		transcriptions.current = transcriptions.current.then(() => transcribe(audio));
	};

	useEffect(() => {
		latest.current = { handleSpeech, onWords };
	});

	const start = async () => {
		if (sessionRef.current) return;
		const session: ListeningSession = { detector: null };
		const isCurrent = () => sessionRef.current === session;
		sessionRef.current = session;
		try {
			const detector = await voiceDetection().MicVAD.new({
				baseAssetPath: VAD_ASSET_PATH,
				onnxWASMBasePath: VAD_ASSET_PATH,
				onSpeechStart: () => setIsSpeaking(true),
				onVADMisfire: () => setIsSpeaking(false),
				onSpeechEnd: (audio) => latest.current?.handleSpeech(audio),
			});
			if (!isCurrent()) {
				void detector.destroy();
				return;
			}
			session.detector = detector;
			void detector.start();
			setIsListening(true);
		} catch (error) {
			if (!isCurrent()) return;
			sessionRef.current = null;
			dispatch(toastShown(failureReason(error, 'Microphone access denied'), 'error'));
		}
	};

	const stop = useCallback(() => {
		void sessionRef.current?.detector?.destroy();
		sessionRef.current = null;
		setIsListening(false);
		setIsSpeaking(false);
	}, []);
	useEffect(() => stop, [stop]);

	return { isListening, isSpeaking, isTranscribing: waitingPhrases > 0, stop, toggle: isListening ? stop : start };
}
