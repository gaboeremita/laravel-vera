import { useEffect, useRef } from 'react';

const DOT = 2;
const SPACING = 7;
const MS_PER_DOT = 60;
// Speech is far quieter than the loudest sound a microphone can give.
const GAIN = 6;

function loudness(analyser: AnalyserNode, samples: Float32Array<ArrayBuffer>) {
	analyser.getFloatTimeDomainData(samples);
	return Math.min(1, GAIN * Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length));
}

function drawLevels(canvas: HTMLCanvasElement, levels: number[]) {
	const { clientWidth: width, clientHeight: height } = canvas;
	canvas.width = width * devicePixelRatio;
	canvas.height = height * devicePixelRatio;
	const context = canvas.getContext('2d');
	if (!context) return;
	context.scale(devicePixelRatio, devicePixelRatio);
	context.fillStyle = getComputedStyle(canvas).color;
	for (let index = 0; index * SPACING < width; index++) {
		const barHeight = DOT + (levels[index] ?? 0) * (height - DOT);
		context.fillRect(width - DOT - index * SPACING, (height - barHeight) / 2, DOT, barHeight);
	}
}

/** A row of dots that rise with the sound of `stream`, the newest at the right. */
export default function RecordingWave({ stream }: { stream: MediaStream }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const audio = new AudioContext();
		const analyser = audio.createAnalyser();
		audio.createMediaStreamSource(stream).connect(analyser);
		const samples = new Float32Array(analyser.fftSize);
		let levels: number[] = [];
		const timer = setInterval(() => {
			const canvas = canvasRef.current;
			if (!canvas) return;
			levels = [loudness(analyser, samples), ...levels].slice(0, Math.ceil(canvas.clientWidth / SPACING));
			drawLevels(canvas, levels);
		}, MS_PER_DOT);
		return () => {
			clearInterval(timer);
			void audio.close();
		};
	}, [stream]);

	return <canvas ref={canvasRef} role="img" aria-label="Recording your dictation" className="h-5 w-full text-fg-2" />;
}
