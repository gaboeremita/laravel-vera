import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from './api.ts';
import { spokenWords } from './parsers.ts';

/** A line spoken in an assistant's voice, as an audio blob. `instructions` say how to speak it. */
export async function synthesizeSpeech(assistantId: number | string, text: string, instructions: string | null = null): Promise<Blob> {
	const response = await api.post(route('voice.synthesize', { assistant: assistantId }), { text, ...(instructions && { instructions }) });
	await ensureOk(response);
	return response.blob();
}

/** Plays a recording, and resolves to its player once it has started. */
export async function playRecording(recording: Blob): Promise<HTMLAudioElement> {
	const url = URL.createObjectURL(recording);
	const player = new Audio(url);
	player.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
	await player.play();
	return player;
}

/** The words said in a recording, empty when it only holds sounds. */
export async function transcribeSpeech(assistantId: number | string, recording: Blob): Promise<string> {
	const formData = new FormData();
	formData.append('audio', recording);
	const { text } = await readJson<{ text: string | null }>(await api.postForm(route('voice.transcribe', { assistant: assistantId }), formData));
	return spokenWords(text);
}
