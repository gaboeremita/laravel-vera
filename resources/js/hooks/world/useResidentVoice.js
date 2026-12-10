import { useEffect, useEffectEvent } from 'react';
import { PositionalAudio } from 'three';

const VOICE_HEIGHT = 1.5;
const VOICE_REF_DISTANCE = 2;
const VOICE_ROLLOFF = 1.2;

/**
 * Lets a resident be heard from where they stand: `live.residentVoices` plays
 * a recording at their mouth and resolves to how many seconds it lasts, or to
 * null when it can't be played there.
 */
export default function useResidentVoice({ loaded, residentId, bodyRef, stanceRef, live, onVoice }) {
	const { residentVoices, audioListener } = live;
	const announce = useEffectEvent((seconds) => onVoice(seconds));

	useEffect(() => {
		if (!loaded) return undefined;
		const stance = stanceRef.current;
		const voices = residentVoices.current;
		let voice = null;
		voices.set(residentId, async (audioBlob) => {
			const listener = audioListener.current;
			if (!listener || !bodyRef.current) return null;
			if (listener.context.state === 'suspended') await listener.context.resume();
			const buffer = await listener.context.decodeAudioData(await audioBlob.arrayBuffer());
			if (!bodyRef.current) return null;
			if (!voice) {
				voice = new PositionalAudio(listener);
				voice.setRefDistance(VOICE_REF_DISTANCE);
				voice.setRolloffFactor(VOICE_ROLLOFF);
				voice.position.set(0, VOICE_HEIGHT, 0);
				bodyRef.current.group.add(voice);
			}
			if (voice.isPlaying) voice.stop();
			voice.setBuffer(buffer);
			voice.play();
			stance.talkingUntil = performance.now() / 1000 + buffer.duration;
			announce(buffer.duration);
			return buffer.duration;
		});
		return () => {
			voices.delete(residentId);
			if (voice?.isPlaying) voice.stop();
			voice?.removeFromParent();
		};
	}, [loaded, residentId, bodyRef, stanceRef, residentVoices, audioListener]);
}
