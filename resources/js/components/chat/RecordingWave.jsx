import { useEffect, useRef } from 'react';

const DOT = 2;
const SPACING = 7;
const MS_PER_DOT = 60;
// Speech is far quieter than the loudest sound a microphone can give.
const GAIN = 6;

function loudness(analyser, samples) {
	analyser.getFloatTimeDomainData(samples);
	return Math.min(1, GAIN * Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length));
}

function drawLevels(canvas, levels) {
	const { clientWidth: width, clientHeight: height } = canvas;
	canvas.width = width * devicePixelRatio;
	canvas.height = height * devicePixelRatio;
	const context = canvas.getContext('2d');
	context.scale(devicePixelRatio, devicePixelRatio);
	context.fillStyle = getComputedStyle(canvas).color;
	for (let index = 0; index * SPACING < width; index++) {
		const barHeight = DOT + (levels[index] ?? 0) * (height - DOT);
		context.fillRect(width - DOT - index * SPACING, (height - barHeight) / 2, DOT, barHeight);
	}
}

/** A row of dots that rise with the sound of `stream`, the newest at the right. */
export default function RecordingWave({ stream }) {
	const canvasRef = useRef(null);

	useEffect(() => {
		const audio = new AudioContext();
		const analyser = audio.createAnalyser();
		audio.createMediaStreamSource(stream).connect(analyser);
		const samples = new Float32Array(analyser.fftSize);
		let levels = [];
		const timer = setInterval(() => {
			const canvas = canvasRef.current;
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
