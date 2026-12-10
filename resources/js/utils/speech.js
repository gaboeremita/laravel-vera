import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from './api.js';
import { spokenWords } from './parsers.js';

/** A line spoken in an assistant's voice, as an audio blob. `instructions` say how to speak it. */
export async function synthesizeSpeech(assistantId, text, instructions = null) {
	const response = await api.post(route('voice.synthesize', { assistant: assistantId }), { text, ...(instructions && { instructions }) });
	await ensureOk(response);
	return response.blob();
}

/** Plays a recording, and resolves to its player once it has started. */
export async function playRecording(recording) {
	const url = URL.createObjectURL(recording);
	const player = new Audio(url);
	player.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
	await player.play();
	return player;
}

/** The words said in a recording, empty when it only holds sounds. */
export async function transcribeSpeech(assistantId, recording) {
	const formData = new FormData();
	formData.append('audio', recording, 'speech.wav');
	const { text } = await readJson(await api.postForm(route('voice.transcribe', { assistant: assistantId }), formData));
	return spokenWords(text);
}
