import { useState } from 'react';
import { route } from 'ziggy-js';
import type { AddToast } from '../../hooks/useToast.ts';
import type { Assistant } from '../../types/assistants.ts';
import { api, ensureOk, readJson, toFormData } from '../../utils/api.ts';
import { modelExtension } from '../../utils/assistantBody.ts';
import { previewUrlOf } from '../../utils/imagePreview.ts';
import { reportChange } from '../../utils/reportChange.ts';
import { FileUploadField, ImageUploadField } from '../common/fields/UploadFields.tsx';

interface AssistantModelFilesProps {
	assistant: Assistant;
	onModelUploaded: () => Promise<void>;
	addToast: AddToast;
}

/**
 * The files of a saved assistant's 3D avatar: the model, its low-detail
 * version and the picture in the assistants menu. Each change is saved at
 * once. `onModelUploaded` is called after a new model file.
 */
export default function AssistantModelFiles({ assistant, onModelUploaded, addToast }: AssistantModelFilesProps) {
	const extension = modelExtension(assistant.body);
	const [modelName, setModelName] = useState(assistant.vrm_url ? assistant.vrm_original_name || `avatar.${extension}` : null);
	const [hasLowDetail, setHasLowDetail] = useState(Boolean(assistant.vrm_lod_url));
	const [cardImageUrl, setCardImageUrl] = useState(assistant.image_url);
	const [isUploadingCard, setIsUploadingCard] = useState(false);

	const upload = async (routeName: 'assistants.vrm.store' | 'assistants.vrm.lod.store' | 'assistants.image.store', fields: Record<string, File>) => readJson<unknown>(await api.postForm(route(routeName, { assistant: assistant.id }), toFormData(fields)));
	const destroy = async (routeName: 'assistants.vrm.destroy' | 'assistants.vrm.lod.destroy') => ensureOk(await api.delete(route(routeName, { assistant: assistant.id })));
	const typeLabel = extension.toUpperCase();

	const uploadModel = (vrm: File) => reportChange(addToast, { success: `${typeLabel} file uploaded`, failure: `Failed to upload the ${typeLabel} file` }, async () => {
		await upload('assistants.vrm.store', { vrm });
		setModelName(vrm.name);
		setHasLowDetail(false);
		await onModelUploaded();
	});
	const deleteModel = () => reportChange(addToast, { success: `${typeLabel} file deleted`, failure: `Failed to delete the ${typeLabel} file` }, async () => {
		await destroy('assistants.vrm.destroy');
		setModelName(null);
		setHasLowDetail(false);
	});
	const uploadLowDetail = (vrm: File) => reportChange(addToast, { success: 'Low-detail model uploaded', failure: 'Failed to upload the low-detail model' }, async () => {
		await upload('assistants.vrm.lod.store', { vrm });
		setHasLowDetail(true);
	});
	const deleteLowDetail = () => reportChange(addToast, { success: 'Low-detail model deleted', failure: 'Failed to delete the low-detail model' }, async () => {
		await destroy('assistants.vrm.lod.destroy');
		setHasLowDetail(false);
	});
	const uploadCardImage = (image: File) => reportChange(addToast, { success: 'Card image updated', failure: 'Failed to upload card image', setIsBusy: setIsUploadingCard }, async () => {
		await upload('assistants.image.store', { image });
		setCardImageUrl(previewUrlOf(image));
	});

	return (
		<>
			<FileUploadField
				label={`${typeLabel} File`}
				accept={`.${extension}`}
				filename={modelName}
				uploadLabel={`UPLOAD .${typeLabel}`}
				deleteQuestion="Delete the avatar's model file?"
				onUpload={uploadModel}
				onDelete={deleteModel}
			/>
			{modelName && (
				<FileUploadField
					label="Low-Detail Model"
					hint="optional; drawn in worlds when the avatar is far away"
					accept={`.${extension}`}
					filename={hasLowDetail ? 'Uploaded' : null}
					uploadLabel={`UPLOAD .${typeLabel}`}
					canReplace
					deleteQuestion="Delete the avatar's low-detail model?"
					onUpload={uploadLowDetail}
					onDelete={deleteLowDetail}
				/>
			)}
			<ImageUploadField label="Card Image" hint="shown in the assistants menu" previewUrl={cardImageUrl} isUploading={isUploadingCard} onUpload={(image) => void uploadCardImage(image)} />
		</>
	);
}
