const SPEECH_BITS_PER_SECOND = 32000;

export interface MicrophoneRecording {
	stream: MediaStream;
	recording: Promise<Blob>;
	stop: () => void;
}

/**
 * Records the microphone until `stop()` or until `signal` aborts, and turns it
 * off. `recording` resolves to the whole recording, and `stream` is the live sound.
 */
export async function recordMicrophone(signal: AbortSignal): Promise<MicrophoneRecording> {
	const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	const turnOff = () => stream.getTracks().forEach((track) => { track.stop(); });
	if (signal.aborted) {
		turnOff();
		throw signal.reason;
	}

	const recorder = new MediaRecorder(stream, { audioBitsPerSecond: SPEECH_BITS_PER_SECOND });
	const stop = () => {
		if (recorder.state !== 'inactive') recorder.stop();
	};
	const chunks: Blob[] = [];
	const recording = new Promise<Blob>((resolve, reject) => {
		recorder.ondataavailable = ({ data }) => { chunks.push(data); };
		recorder.onerror = ({ error }) => { reject(error as Error); };
		recorder.onstop = () => {
			turnOff();
			resolve(new Blob(chunks, { type: recorder.mimeType }));
		};
	});
	signal.addEventListener('abort', stop, { once: true });
	recorder.start();

	return { stream, recording, stop };
}
