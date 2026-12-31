import type { FieldDictation } from '../../hooks/useDictation.ts';
import RecordingWave from './RecordingWave.tsx';

/** What a FieldBox shows in place of its field while it is dictated. `dictation` is what useDictationField returns. */
export default function DictationProgress({ dictation }: { dictation: FieldDictation }) {
	return (
		<div className="flex h-7 items-center px-2 text-sm">
			{dictation.stream && !dictation.isTranscribing
				? <RecordingWave stream={dictation.stream} />
				: <span role="status" className="text-fg-3">{dictation.isTranscribing ? 'Transcribing...' : 'Starting the microphone...'}</span>}
		</div>
	);
}
