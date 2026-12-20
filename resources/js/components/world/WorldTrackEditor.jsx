import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, toFormData } from '../../utils/api.js';
import { reportChange } from '../../utils/reportChange.js';
import { FileUploadField } from '../common/fields/UploadFields.jsx';

/** The music that plays in a region. */
export default function WorldTrackEditor({ worldId, regionId, trackOriginalName, addToast }) {
	const [filename, setFilename] = useState(trackOriginalName ?? null);

	const upload = (track) => reportChange(addToast, { success: 'Track updated', failure: 'Failed to upload track' }, async () => {
		await ensureOk(await api.postForm(route('worlds.regions.track.store', { world: worldId, region: regionId }), toFormData({ track })));
		setFilename(track.name);
	});

	const remove = () => reportChange(addToast, { success: 'Track removed', failure: 'Failed to remove track' }, async () => {
		await ensureOk(await api.delete(route('worlds.regions.track.destroy', { world: worldId, region: regionId })));
		setFilename(null);
	});

	return <FileUploadField label="Background Music (.mp3, .wav)" accept="audio/mpeg,audio/wav,.mp3,.wav" uploadLabel="UPLOAD MUSIC" filename={filename} canReplace onUpload={upload} onDelete={remove} />;
}
