interface Sound {
	url: string;
	hash: string;
}

let audioContext: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer>>();

function sharedAudioContext(): AudioContext {
	audioContext ??= new AudioContext();
	return audioContext;
}

/**
 * Decoded sounds by content hash: a sound shared by several items, or used
 * again later, is fetched and decoded once.
 */
function bufferFor({ url, hash }: Sound): Promise<AudioBuffer> {
	const cached = buffers.get(hash);
	if (cached) return cached;

	const context = sharedAudioContext();
	const loading = fetch(url)
		.then((response) => {
			if (!response.ok) throw new Error(`Sound ${hash} failed to load`);
			return response.arrayBuffer();
		})
		.then((data) => context.decodeAudioData(data));
	loading.catch(() => buffers.delete(hash));
	buffers.set(hash, loading);
	return loading;
}

export async function playSound(sound: { url?: string | null; hash?: string | null } | null | undefined, volume = 0.7): Promise<void> {
	if (!sound?.url || !sound.hash) return;
	const buffer = await bufferFor({ url: sound.url, hash: sound.hash });
	const context = sharedAudioContext();
	if (context.state === 'suspended') await context.resume();
	const source = context.createBufferSource();
	source.buffer = buffer;
	const gain = context.createGain();
	gain.gain.value = volume;
	source.connect(gain).connect(context.destination);
	source.start();
}
