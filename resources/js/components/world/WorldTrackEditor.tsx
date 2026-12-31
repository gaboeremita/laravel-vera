import { useDeleteTrackMutation, useUploadTrackMutation } from '../../store/world/regions.ts';
import { FileUploadField } from '../common/fields/UploadFields.tsx';

interface WorldTrackEditorProps {
	worldId: number;
	regionId: number;
	trackOriginalName: string | null | undefined;
}

/** The music that plays in a region. */
export default function WorldTrackEditor({ worldId, regionId, trackOriginalName }: WorldTrackEditorProps) {
	const [uploadTrack] = useUploadTrackMutation();
	const [deleteTrack] = useDeleteTrackMutation();

	return (
		<FileUploadField
			label="Background Music (.mp3, .wav)"
			accept="audio/mpeg,audio/wav,.mp3,.wav"
			uploadLabel="UPLOAD MUSIC"
			filename={trackOriginalName}
			canReplace
			onUpload={(track) => uploadTrack({ worldId, regionId, track })}
			onDelete={() => deleteTrack({ worldId, regionId })}
		/>
	);
}
