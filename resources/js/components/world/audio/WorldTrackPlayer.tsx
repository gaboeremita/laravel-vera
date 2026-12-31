import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useKeyShortcuts } from '../../../hooks/world/useWorldKeys.ts';
import { musicVolume } from './musicVolume.ts';

const FADE_MS = 600;
const DUCK_FADE_MS = 250;
const DUCK_RELEASE_MS = 1000;
const RESTART_DELAY_MS = 3000;
const VOLUME_STORAGE_KEY = 'worldTrackVolume';

const DEFAULT_VOLUME = 0.5;

function readStoredVolume() {
	const stored = localStorage.getItem(VOLUME_STORAGE_KEY);
	const volume = stored === null ? NaN : Number(stored);
	return volume >= 0 && volume <= 1 ? volume : DEFAULT_VOLUME;
}

const play = async (audio: HTMLAudioElement) => {
	try {
		await audio.play();
	} catch (error) {
		// Pausing before the music has started is how leaving or pausing the world ends it.
		if (!(error instanceof Error && error.name === 'AbortError')) console.error("[WorldTrackPlayer] could not play the world's music", error);
	}
};

function fade(audio: HTMLAudioElement, from: number, to: number, duration: number) {
	const steps = 20;
	const stepMs = duration / steps;
	let step = 0;
	audio.volume = from;
	const interval = setInterval(() => {
		step += 1;
		audio.volume = from + ((to - from) * step) / steps;
		if (step >= steps) clearInterval(interval);
	}, stepMs);
	return () => clearInterval(interval);
}

interface WorldTrackPlayerProps {
	trackUrl: string | null | undefined;
	isActive: boolean;
	voiceUntil?: number;
}

/**
 * The world's music. The slider follows loudness rather than raw volume, and
 * the music drops while a resident speaks (`voiceUntil`, a timestamp in ms)
 * so their voice carries over it.
 */
export default function WorldTrackPlayer({ trackUrl, isActive, voiceUntil = 0 }: WorldTrackPlayerProps) {
	const audioRef = useRef<HTMLAudioElement>(null);
	const [volume, setVolume] = useState(readStoredVolume);
	const [isMuted, setIsMuted] = useState(false);
	const [releasedFor, setReleasedFor] = useState(voiceUntil);
	const ducked = voiceUntil !== releasedFor;
	const target = musicVolume({ slider: volume, muted: isMuted, ducked });
	const targetRef = useRef(target);
	const cancelTargetFade = useRef<() => void>(null);

	useEffect(() => {
		const audio = audioRef.current;
		if (!audio || !trackUrl || !isActive) return undefined;

		let cancelFade: (() => void) | null = null;
		let restartTimeout: ReturnType<typeof setTimeout> | null = null;

		audio.volume = targetRef.current;
		void play(audio);

		const restart = () => {
			cancelFade = fade(audio, audio.volume, 0, FADE_MS);
			restartTimeout = setTimeout(() => {
				audio.currentTime = 0;
				void play(audio);
				cancelFade = fade(audio, 0, targetRef.current, FADE_MS);
			}, FADE_MS + RESTART_DELAY_MS);
		};

		audio.addEventListener('ended', restart);

		return () => {
			audio.removeEventListener('ended', restart);
			if (cancelFade) cancelFade();
			if (restartTimeout) clearTimeout(restartTimeout);
			audio.pause();
		};
	}, [trackUrl, isActive]);

	useEffect(() => {
		targetRef.current = target;
		const audio = audioRef.current;
		if (!audio) return;
		cancelTargetFade.current?.();
		cancelTargetFade.current = fade(audio, audio.volume, target, DUCK_FADE_MS);
	}, [target]);

	useEffect(() => () => cancelTargetFade.current?.(), []);

	useEffect(() => {
		const remaining = voiceUntil - Date.now();
		const timer = setTimeout(() => setReleasedFor(voiceUntil), remaining <= 0 ? 0 : remaining + DUCK_RELEASE_MS);
		return () => clearTimeout(timer);
	}, [voiceUntil]);

	const toggleMuted = () => setIsMuted((wasMuted) => !wasMuted);
	useKeyShortcuts({ muteMusic: trackUrl ? toggleMuted : null });

	const handleVolumeChange = (event: ChangeEvent<HTMLInputElement>) => {
		const next = Number(event.target.value);
		setVolume(next);
		setIsMuted(false);
		localStorage.setItem(VOLUME_STORAGE_KEY, String(next));
	};

	if (!trackUrl) return null;

	return (
		<>
			<audio ref={audioRef} src={trackUrl} preload="auto" />
			<div className="absolute right-5 top-5 z-10 flex items-center gap-2 border border-line-1 bg-bg-0/90 px-3 py-2">
				<button
					type="button"
					onClick={toggleMuted}
					className="text-fg-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.625)] hover:text-fg-1"
					title="Toggle mute (N)"
				>
					{isMuted ? 'UNMUTE' : 'MUTE'}
				</button>
				<input
					type="range"
					min="0"
					max="1"
					step="0.01"
					value={isMuted ? 0 : volume}
					onChange={handleVolumeChange}
					className="w-24 accent-accent"
				/>
			</div>
		</>
	);
}
