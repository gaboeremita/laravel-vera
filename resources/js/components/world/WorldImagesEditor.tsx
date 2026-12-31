import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson, toFormData } from '../../utils/api.ts';
import { previewUrlOf } from '../../utils/imagePreview.ts';
import { reportChange } from '../../utils/reportChange.ts';
import { FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import { ImageUploadField } from '../common/fields/UploadFields.tsx';
import { useAppDispatch } from '../../store/hooks.ts';

interface WorldImagesEditorProps {
	routePrefix: 'worlds.image' | 'worlds.regions.image';
	routeParams: { world: number; region?: number };
	cardImageUrl: string | null | undefined;
	portraitImageUrl: string | null | undefined;
}

interface ImageUpload {
	kind: 'card' | 'portrait';
	image: File;
	setPreview: (previewUrl: string) => void;
	setIsBusy: (isBusy: boolean) => void;
	label: string;
}

export default function WorldImagesEditor({ routePrefix, routeParams, cardImageUrl, portraitImageUrl }: WorldImagesEditorProps) {
	const dispatch = useAppDispatch();
	const [cardPreview, setCardPreview] = useState(cardImageUrl ?? null);
	const [portraitPreview, setPortraitPreview] = useState(portraitImageUrl ?? null);
	const [isUploadingCard, setIsUploadingCard] = useState(false);
	const [isUploadingPortrait, setIsUploadingPortrait] = useState(false);

	const upload = ({ kind, image, setPreview, setIsBusy, label }: ImageUpload) => dispatch(reportChange({ success: `${label} image updated`, failure: `Failed to upload ${label.toLowerCase()} image`, setIsBusy }, async () => {
		await readJson(await api.postForm(route(`${routePrefix}.${kind}.store`, { ...routeParams }), toFormData({ image })));
		setPreview(previewUrlOf(image));
	}));

	return (
		<div>
			<label className={FIELD_LABEL}>Images</label>
			<div className="flex flex-wrap gap-6 pl-4 border-l border-line-1">
				<ImageUploadField
					label="Card Image"
					hint="shown in the worlds menu"
					previewUrl={cardPreview}
					isUploading={isUploadingCard}
					onUpload={(image) => void upload({ kind: 'card', image, setPreview: setCardPreview, setIsBusy: setIsUploadingCard, label: 'Card' })}
				/>
				<ImageUploadField
					label="Portrait Image"
					hint="shown while browsing this world's sessions"
					previewUrl={portraitPreview}
					isUploading={isUploadingPortrait}
					onUpload={(image) => void upload({ kind: 'portrait', image, setPreview: setPortraitPreview, setIsBusy: setIsUploadingPortrait, label: 'Portrait' })}
				/>
			</div>
		</div>
	);
}
