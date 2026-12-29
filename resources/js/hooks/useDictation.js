import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { recordMicrophone } from '../utils/microphone.js';
import { transcribeSpeech } from '../utils/speech.js';

/**
 * Dictation into one field at a time, since there is one microphone: records
 * from `start` to `stop`, and gives the field everything the user said. Each
 * field takes part through useDictationField.
 */
export function useDictation({ assistantId, addToast }) {
	const [fieldId, setFieldId] = useState(null);
	const [stream, setStream] = useState(null);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const sessionRef = useRef(null);

	const start = async (id, onWords) => {
		const session = { fieldId: id, cancellation: new AbortController(), recorder: null };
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
			else addToast('No words were heard in the dictation', 'error');
		} catch (error) {
			if (!signal.aborted) addToast(error.message || 'Unable to dictate', 'error');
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
	const discard = useCallback((id) => {
		if (sessionRef.current?.fieldId === id) sessionRef.current.cancellation.abort();
	}, []);

	return { fieldId, isTranscribing, stream, start, stop, discard };
}

/**
 * The dictation of one field, which gets the words through `onWords`. It is
 * blocked while another field is dictated. A field that goes away discards its recording.
 */
export function useDictationField({ fieldId, isTranscribing, stream, start, stop, discard }, onWords) {
	const id = useId();
	// The words arrive after later renders, so they go to the latest callback.
	const latest = useRef(null);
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
		toggle: isActive ? stop : () => void start(id, (words) => latest.current(words)),
	};
}
