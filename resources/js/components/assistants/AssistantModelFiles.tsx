import { useDeleteAvatarFileMutation, useUploadAvatarFileMutation } from '../../store/assistants.ts';
import type { Assistant } from '../../types/assistants.ts';
import { modelExtension } from '../../utils/assistantBody.ts';
import { FileUploadField, ImageUploadField } from '../common/fields/UploadFields.tsx';

/**
 * The files of a saved assistant's 3D avatar: the model, its low-detail
 * version and the picture in the assistants menu. Each change is saved at once.
 */
export default function AssistantModelFiles({ assistant }: { assistant: Assistant }) {
	const [uploadFile] = useUploadAvatarFileMutation();
	const [uploadCardImage, { isLoading: isUploadingCard }] = useUploadAvatarFileMutation();
	const [deleteFile] = useDeleteAvatarFileMutation();
	const extension = modelExtension(assistant.body);
	const typeLabel = extension.toUpperCase();
	const modelName = assistant.vrm_url ? assistant.vrm_original_name || `avatar.${extension}` : null;
	const files = { assistantId: assistant.id };

	return (
		<>
			<FileUploadField
				label={`${typeLabel} File`}
				accept={`.${extension}`}
				filename={modelName}
				uploadLabel={`UPLOAD .${typeLabel}`}
				deleteQuestion="Delete the avatar's model file?"
				onUpload={(file) => uploadFile({ ...files, kind: 'model', file, messages: { success: `${typeLabel} file uploaded`, failure: `Failed to upload the ${typeLabel} file` } })}
				onDelete={() => deleteFile({ ...files, kind: 'model', messages: { success: `${typeLabel} file deleted`, failure: `Failed to delete the ${typeLabel} file` } })}
			/>
			{modelName && (
				<FileUploadField
					label="Low-Detail Model"
					hint="optional; drawn in worlds when the avatar is far away"
					accept={`.${extension}`}
					filename={assistant.vrm_lod_url ? 'Uploaded' : null}
					uploadLabel={`UPLOAD .${typeLabel}`}
					canReplace
					deleteQuestion="Delete the avatar's low-detail model?"
					onUpload={(file) => uploadFile({ ...files, kind: 'lowDetailModel', file, messages: { success: 'Low-detail model uploaded', failure: 'Failed to upload the low-detail model' } })}
					onDelete={() => deleteFile({ ...files, kind: 'lowDetailModel', messages: { success: 'Low-detail model deleted', failure: 'Failed to delete the low-detail model' } })}
				/>
			)}
			<ImageUploadField
				label="Card Image"
				hint="shown in the assistants menu"
				previewUrl={assistant.image_url}
				isUploading={isUploadingCard}
				onUpload={(file) => void uploadCardImage({ ...files, kind: 'cardImage', file, messages: { success: 'Card image updated', failure: 'Failed to upload card image' } })}
			/>
		</>
	);
}
