import RecordingWave from './RecordingWave.jsx';

/** What a FieldBox shows in place of its field while it is dictated. `dictation` is what useDictationField returns. */
export default function DictationProgress({ dictation }) {
	return (
		<div className="flex h-7 items-center px-2 text-sm">
			{dictation.stream && !dictation.isTranscribing
				? <RecordingWave stream={dictation.stream} />
				: <span role="status" className="text-fg-3">{dictation.isTranscribing ? 'Transcribing...' : 'Starting the microphone...'}</span>}
		</div>
	);
}
