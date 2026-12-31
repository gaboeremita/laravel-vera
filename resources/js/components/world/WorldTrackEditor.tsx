import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, toFormData } from '../../utils/api.ts';
import { reportChange } from '../../utils/reportChange.ts';
import { FileUploadField } from '../common/fields/UploadFields.tsx';
import { useAppDispatch } from '../../store/hooks.ts';

interface WorldTrackEditorProps {
	worldId: number;
	regionId: number;
	trackOriginalName: string | null | undefined;
}

/** The music that plays in a region. */
export default function WorldTrackEditor({ worldId, regionId, trackOriginalName }: WorldTrackEditorProps) {
	const dispatch = useAppDispatch();
	const [filename, setFilename] = useState(trackOriginalName ?? null);

	const upload = (track: File) => dispatch(reportChange({ success: 'Track updated', failure: 'Failed to upload track' }, async () => {
		await ensureOk(await api.postForm(route('worlds.regions.track.store', { world: worldId, region: regionId }), toFormData({ track })));
		setFilename(track.name);
	}));

	const remove = () => dispatch(reportChange({ success: 'Track removed', failure: 'Failed to remove track' }, async () => {
		await ensureOk(await api.delete(route('worlds.regions.track.destroy', { world: worldId, region: regionId })));
		setFilename(null);
	}));

	return <FileUploadField label="Background Music (.mp3, .wav)" accept="audio/mpeg,audio/wav,.mp3,.wav" uploadLabel="UPLOAD MUSIC" filename={filename} canReplace onUpload={upload} onDelete={remove} />;
}
