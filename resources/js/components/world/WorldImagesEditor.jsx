import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson, toFormData } from '../../utils/api.js';
import { previewUrlOf } from '../../utils/imagePreview.js';
import { reportChange } from '../../utils/reportChange.js';
import { FIELD_LABEL } from '../../utils/formFieldStyles.js';
import { ImageUploadField } from '../common/fields/UploadFields.jsx';

export default function WorldImagesEditor({ routePrefix, routeParams, cardImageUrl, portraitImageUrl, addToast }) {
	const [cardPreview, setCardPreview] = useState(cardImageUrl ?? null);
	const [portraitPreview, setPortraitPreview] = useState(portraitImageUrl ?? null);
	const [isUploadingCard, setIsUploadingCard] = useState(false);
	const [isUploadingPortrait, setIsUploadingPortrait] = useState(false);

	const upload = (routeName, image, setPreview, setIsBusy, label) => reportChange(addToast, { success: `${label} image updated`, failure: `Failed to upload ${label.toLowerCase()} image`, setIsBusy }, async () => {
		await readJson(await api.postForm(route(routeName, routeParams), toFormData({ image })));
		setPreview(previewUrlOf(image));
	});

	return (
		<div>
			<label className={FIELD_LABEL}>Images</label>
			<div className="flex flex-wrap gap-6 pl-4 border-l border-line-1">
				<ImageUploadField
					label="Card Image"
					hint="shown in the worlds menu"
					previewUrl={cardPreview}
					isUploading={isUploadingCard}
					onUpload={(file) => upload(`${routePrefix}.card.store`, file, setCardPreview, setIsUploadingCard, 'Card')}
				/>
				<ImageUploadField
					label="Portrait Image"
					hint="shown while browsing this world's sessions"
					previewUrl={portraitPreview}
					isUploading={isUploadingPortrait}
					onUpload={(file) => upload(`${routePrefix}.portrait.store`, file, setPortraitPreview, setIsUploadingPortrait, 'Portrait')}
				/>
			</div>
		</div>
	);
}
