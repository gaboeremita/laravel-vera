import { useUploadWorldImageMutation } from '../../store/world/worlds.ts';
import { FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import { ImageUploadField } from '../common/fields/UploadFields.tsx';

interface WorldImagesEditorProps {
	worldId: number;
	/** The region the images are of. Without one they are the world's. */
	regionId?: number;
	cardImageUrl: string | null | undefined;
	portraitImageUrl: string | null | undefined;
}

export default function WorldImagesEditor({ worldId, regionId, cardImageUrl, portraitImageUrl }: WorldImagesEditorProps) {
	const [uploadCard, { isLoading: isUploadingCard }] = useUploadWorldImageMutation();
	const [uploadPortrait, { isLoading: isUploadingPortrait }] = useUploadWorldImageMutation();

	return (
		<div>
			<label className={FIELD_LABEL}>Images</label>
			<div className="flex flex-wrap gap-6 pl-4 border-l border-line-1">
				<ImageUploadField
					label="Card Image"
					hint="shown in the worlds menu"
					previewUrl={cardImageUrl}
					isUploading={isUploadingCard}
					onUpload={(image) => void uploadCard({ worldId, regionId, kind: 'card', image })}
				/>
				<ImageUploadField
					label="Portrait Image"
					hint="shown while browsing this world's sessions"
					previewUrl={portraitImageUrl}
					isUploading={isUploadingPortrait}
					onUpload={(image) => void uploadPortrait({ worldId, regionId, kind: 'portrait', image })}
				/>
			</div>
		</div>
	);
}
