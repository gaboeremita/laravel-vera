import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { recordMicrophone } from '../utils/microphone.ts';
import type { MicrophoneRecording } from '../utils/microphone.ts';
import { failureReason } from '../utils/failureReason.ts';
import { transcribeSpeech } from '../utils/speech.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

type OnWords = (words: string) => void;

interface DictationOptions {
	assistantId: number | string;
}

export interface Dictation {
	fieldId: string | null;
	isTranscribing: boolean;
	stream: MediaStream | null;
	start: (id: string, onWords: OnWords) => Promise<void>;
	stop: () => void;
	discard: (id: string) => void;
}

interface DictationSession {
	fieldId: string;
	cancellation: AbortController;
	recorder: MicrophoneRecording | null;
}

export interface FieldDictation {
	isActive: boolean;
	isBlocked: boolean;
	isTranscribing: boolean;
	stream: MediaStream | null;
	toggle: () => void;
}

/**
 * Dictation into one field at a time, since there is one microphone: records
 * from `start` to `stop`, and gives the field everything the user said. Each
 * field takes part through useDictationField.
 */
export function useDictation({ assistantId }: DictationOptions): Dictation {
	const dispatch = useAppDispatch();
	const [fieldId, setFieldId] = useState<string | null>(null);
	const [stream, setStream] = useState<MediaStream | null>(null);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const sessionRef = useRef<DictationSession>(null);

	const start = async (id: string, onWords: OnWords) => {
		const session: DictationSession = { fieldId: id, cancellation: new AbortController(), recorder: null };
		const { signal } = session.cancellation;
		sessionRef.current = session;
		setFieldId(id);
		try {
			session.recorder = await recordMicrophone(signal);
			setStream(session.recorder.stream);
			const recording = await session.recorder.recording;
			if (signal.aborted) return;
			setIsTranscribing(true);
			const words = await transcribeSpeech(assistantId, recording);
			if (signal.aborted) return;
			if (words) onWords(words);
			else dispatch(toastShown('No words were heard in the dictation', 'error'));
		} catch (error) {
			if (!signal.aborted) dispatch(toastShown(failureReason(error, 'Unable to dictate'), 'error'));
		} finally {
			setStream(null);
			setIsTranscribing(false);
			setFieldId(null);
		}
	};

	const stop = useCallback(() => {
		const session = sessionRef.current;
		if (session?.recorder) session.recorder.stop();
		else session?.cancellation.abort();
	}, []);
	const discard = useCallback((id: string) => {
		if (sessionRef.current?.fieldId === id) sessionRef.current.cancellation.abort();
	}, []);

	return { fieldId, isTranscribing, stream, start, stop, discard };
}

/**
 * The dictation of one field, which gets the words through `onWords`. It is
 * blocked while another field is dictated. A field that goes away discards its recording.
 */
export function useDictationField({ fieldId, isTranscribing, stream, start, stop, discard }: Dictation, onWords: OnWords): FieldDictation {
	const id = useId();
	// The words arrive after later renders, so they go to the latest callback.
	const latest = useRef<OnWords>(null);
	useEffect(() => {
		latest.current = onWords;
	});
	useEffect(() => () => discard(id), [discard, id]);

	const isActive = fieldId === id;

	return {
		isActive,
		isBlocked: fieldId !== null && !isActive,
		isTranscribing: isActive && isTranscribing,
		stream: isActive ? stream : null,
		toggle: isActive ? stop : () => void start(id, (words) => latest.current?.(words)),
	};
}
