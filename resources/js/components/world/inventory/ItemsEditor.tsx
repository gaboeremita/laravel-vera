import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { previewUrlOf } from '../../../utils/imagePreview.ts';
import Accordion from '../../common/Accordion.tsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.tsx';
import { FormActions } from '../../common/FormButtons.tsx';
import NumberField from '../../common/fields/NumberField.tsx';
import SelectField, { GroupedSelect } from '../../common/fields/SelectField.tsx';
import TextAreaField from '../../common/fields/TextAreaField.tsx';
import TextField from '../../common/fields/TextField.tsx';
import Toggle from '../../common/fields/Toggle.tsx';
import FactSelect from '../facts/FactSelect.tsx';
import ItemListField from './ItemListField.tsx';
import ItemThumb from './ItemThumb.tsx';
import UnlimitedAmountInput from './UnlimitedAmountInput.tsx';
import { ImageUploadField } from '../../common/fields/UploadFields.tsx';
import SoundUploadField from './SoundUploadField.tsx';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.ts';
import useFormDraft from '../../../hooks/useFormDraft.ts';
import { useAppDispatch } from '../../../store/hooks.ts';
import { toastShown } from '../../../store/toasts.ts';
import { useArchiveEntriesQuery } from '../../../store/archives.ts';
import { useWorldFactsQuery } from '../../../store/world/facts.ts';
import { useDeleteItemMutation, useDeleteItemSoundMutation, useItemsQuery, useSaveItemMutation, useUploadItemImageMutation, useUploadItemSoundMutation } from '../../../store/world/items.ts';
import type { ArchiveEntryChoice } from '../../../store/archives.ts';
import type { ItemPayload } from '../../../store/world/items.ts';
import type { FactChoice, Item, Resident } from '../../../types/world.ts';

interface ItemDraft extends ItemPayload {
	contents: string;
	useRequirement: string;
}

/** What an item can be linked to. */
interface ItemLinks {
	items: Item[];
	facts: FactChoice[];
	archiveEntries: ArchiveEntryChoice[];
	residents: Resident[];
}

interface ItemFieldsProps extends ItemLinks {
	draft: ItemDraft;
	setDraft: Dispatch<SetStateAction<ItemDraft>>;
	itemId: number | null;
}

interface ItemRowProps extends ItemLinks {
	worldId: number;
	item: Item;
}

interface NewItemProps extends ItemLinks {
	worldId: number;
	onCreated: () => void;
	onCancel: () => void;
}

interface ItemsEditorProps {
	worldId: number;
	residents: Resident[];
}

/** A file to upload once the item exists. */
interface PickedFile {
	file: File;
	previewUrl: string;
}

const NEW_ITEM: ItemDraft = { name: '', description: '', basePrice: null, contents: '', useRequirement: '', consumedOnUse: false, releasesCredits: 0, releasesItems: [], revealsFactId: null, stateEntryId: null, offeredByAssistantId: null };
const HINT = 'normal-case text-fg-3';

function toDraft({ id, cardImageUrl, soundUrl, soundHash, usage, ...item }: Item): ItemDraft {
	return { ...NEW_ITEM, ...item, contents: item.contents ?? '', useRequirement: item.useRequirement ?? '', releasesItems: item.releasesItems ?? [] };
}

function toPayload(draft: ItemDraft): ItemPayload {
	return {
		name: draft.name.trim(),
		description: draft.description.trim(),
		basePrice: draft.basePrice,
		contents: draft.contents.trim() || null,
		useRequirement: draft.useRequirement.trim() || null,
		consumedOnUse: draft.consumedOnUse,
		releasesCredits: draft.releasesCredits,
		releasesItems: draft.releasesItems,
		revealsFactId: draft.revealsFactId ?? null,
		stateEntryId: draft.stateEntryId ?? null,
		offeredByAssistantId: draft.offeredByAssistantId ?? null,
	};
}

const isComplete = (draft: ItemDraft) => draft.name.trim() !== '' && draft.description.trim() !== '';

function ItemFields({ draft, setDraft, items, facts, archiveEntries, residents, itemId }: ItemFieldsProps) {
	const set = <Field extends keyof ItemDraft>(field: Field) => (value: ItemDraft[Field]) => setDraft((current) => ({ ...current, [field]: value }));
	const others = items.filter((item) => item.id !== itemId);
	const assistants = [...new Map(residents.map((resident) => [resident.assistant.id, resident.assistant])).values()];

	return (
		<div className="space-y-3">
			<div className="grid grid-cols-1 md:grid-cols-[1fr_12rem] gap-3">
				<TextField label="Name" value={draft.name} onChange={set('name')} required />
				<NumberField label="Base price" hint="(credits, optional)" min={0} value={draft.basePrice} onChange={(price) => set('basePrice')(price === null ? null : Math.max(0, Math.floor(price)))} />
			</div>
			<TextAreaField label="Description" hint="(what anyone sees at a glance)" value={draft.description} onChange={set('description')} rows={2} required />
			<div className="border-l border-line-1 pl-4 space-y-3">
				<p className="text-fg-3 text-[0.65rem] tracking-[0.15em]">STORY <span className="normal-case tracking-normal">— plain language, judged and narrated by the narrator</span></p>
				<TextAreaField label="Examining it reveals" value={draft.contents} onChange={set('contents')} rows={2} placeholder="A letter signed only with an initial, asking to meet at the old pier." />
				{facts.length > 0 && (
					<div>
						<label className={FIELD_LABEL}>Reveals fact <span className={HINT}>(the player learns it when they examine the item)</span></label>
						<FactSelect facts={facts} value={draft.revealsFactId} onChange={set('revealsFactId')} />
					</div>
				)}
				<TextAreaField label="Using it takes" value={draft.useRequirement} onChange={set('useRequirement')} rows={2} placeholder="The lockbox opens with the four-digit code its owner chose." />
				<div className="grid grid-cols-1 md:grid-cols-[12rem_1fr] gap-3 items-start">
					<div>
						<label className={FIELD_LABEL}>Using it gives credits</label>
						<UnlimitedAmountInput value={draft.releasesCredits} allowUnlimited={false} ariaLabel="Credits released" onChange={set('releasesCredits')} />
					</div>
					<div>
						<p className={FIELD_LABEL}>Using it gives items</p>
						<ItemListField items={others} value={draft.releasesItems} onChange={set('releasesItems')} emptyHint="Define other items first." />
					</div>
				</div>
				<label className="flex items-center gap-3 text-fg-2 text-sm">
					<Toggle checked={draft.consumedOnUse} onChange={() => set('consumedOnUse')(!draft.consumedOnUse)} />
					<span>Used up when used successfully</span>
				</label>
			</div>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
				<div>
					<label className={FIELD_LABEL}>Holding it adds entry <span className={HINT}>(joins the prompt of any resident who holds it)</span></label>
					<GroupedSelect
						ariaLabel="Holding it adds entry"
						emptyLabel="— no entry —"
						options={archiveEntries}
						groupBy={(entry) => entry.archiveName}
						optionLabel={(entry) => entry.title}
						value={draft.stateEntryId}
						onChange={set('stateEntryId')}
					/>
				</div>
				<SelectField label="Offered by" hint="(only they can pass it on, and only by an offer the other resident accepts)" value={draft.offeredByAssistantId} onChange={(id) => set('offeredByAssistantId')(id === '' ? null : Number(id))}>
					<option value="">— anyone can give it —</option>
					{assistants.map((assistant) => <option key={assistant.id} value={assistant.id}>{assistant.name}</option>)}
				</SelectField>
			</div>
		</div>
	);
}

function ItemRow({ worldId, item, items, facts, archiveEntries, residents }: ItemRowProps) {
	const dispatch = useAppDispatch();
	const [collapsed, setCollapsed] = useState(true);
	const { draft, setDraft, isDirty } = useFormDraft(toDraft(item));
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [saveItem, { isLoading: isSaving }] = useSaveItemMutation();
	const [deleteItem] = useDeleteItemMutation();
	const [uploadImage, { isLoading: isUploading }] = useUploadItemImageMutation();
	const [uploadSound, { isLoading: isUploadingSound }] = useUploadItemSoundMutation();
	const [deleteSound] = useDeleteItemSoundMutation();
	const ofItem = { worldId, itemId: item.id };
	const usage = item.usage ?? 0;
	const itemSound = item.soundUrl ? { url: item.soundUrl, hash: item.soundHash } : null;

	const remove = () => {
		setConfirmingDelete(false);
		void deleteItem({ worldId, item });
	};

	return (
		<Accordion
			title={item.name}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			onDelete={() => setConfirmingDelete(true)}
			badge={
				<span className="flex items-center gap-2">
					<ItemThumb item={item} size="sm" />
					{item.basePrice !== null && <span className="text-fg-3 text-[0.65rem] tracking-[0.1em] border border-line-1 px-1.5 py-0.5">{item.basePrice} CR</span>}
				</span>
			}
		>
			<div className="flex gap-5 items-start">
				<div className="space-y-4">
					<ImageUploadField label="Image" hint="optional, shown in inventories" previewUrl={item.cardImageUrl} isUploading={isUploading} onUpload={(image) => void uploadImage({ ...ofItem, image })} />
					<SoundUploadField sound={itemSound} isUploading={isUploadingSound} onPick={(file) => void uploadSound({ ...ofItem, sound: file })} onRemove={() => void deleteSound(ofItem)} onError={(message) => dispatch(toastShown(message, 'error'))} />
				</div>
				<div className="flex-1 min-w-0">
					<ItemFields draft={draft} setDraft={setDraft} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} itemId={item.id} />
				</div>
			</div>
			<FormActions saveLabel={isSaving ? 'SAVING...' : 'SAVE ITEM'} canSave={isDirty && !isSaving && isComplete(draft)} onSave={() => void saveItem({ ...ofItem, payload: toPayload(draft) })} />
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete item"
					message={usage > 0
						? `Delete "${item.name}"? It is used in ${usage} place${usage === 1 ? '' : 's'}: it will be removed from every inventory, starting inventory and activity that names it.`
						: `Delete "${item.name}"?`}
					onConfirm={remove}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</Accordion>
	);
}

function NewItem({ worldId, items, facts, archiveEntries, residents, onCreated, onCancel }: NewItemProps) {
	const dispatch = useAppDispatch();
	const [draft, setDraft] = useState(NEW_ITEM);
	const [createItem, { isLoading: isCreating }] = useSaveItemMutation();
	const [uploadImage, { isLoading: isUploadingImage }] = useUploadItemImageMutation();
	const [uploadSound, { isLoading: isUploadingSound }] = useUploadItemSoundMutation();
	const isSaving = isCreating || isUploadingImage || isUploadingSound;
	const [image, setImage] = useState<PickedFile | null>(null);
	const [sound, setSound] = useState<PickedFile | null>(null);

	const create = async () => {
		const { data: item } = await createItem({ worldId, itemId: null, payload: toPayload(draft) });
		if (!item) return;
		const created = { worldId, itemId: item.id };
		if (image) await uploadImage({ ...created, image: image.file, failure: `${item.name} was created, but its image failed to upload` });
		if (sound) await uploadSound({ ...created, sound: sound.file, failure: `${item.name} was created, but its sound failed to upload` });
		onCreated();
	};

	return (
		<div className="border border-accent/40 bg-accent/5 p-4 space-y-3 hud-enter-fade">
			<p className="text-accent text-[0.65rem] tracking-[0.15em]">NEW ITEM</p>
			<div className="flex gap-5 items-start">
				<div className="space-y-4">
					<ImageUploadField label="Image" hint="optional" previewUrl={image?.previewUrl ?? null} onUpload={(file) => setImage({ file, previewUrl: previewUrlOf(file) })} />
					<SoundUploadField sound={sound} isUploading={false} onPick={(file) => setSound({ file, previewUrl: URL.createObjectURL(file) })} onRemove={() => setSound(null)} onError={(message) => dispatch(toastShown(message, 'error'))} />
				</div>
				<div className="flex-1 min-w-0">
					<ItemFields draft={draft} setDraft={setDraft} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} itemId={null} />
				</div>
			</div>
			<FormActions saveLabel={isSaving ? 'CREATING...' : 'CREATE ITEM'} canSave={!isSaving && isComplete(draft)} onSave={() => void create()} onCancel={onCancel} />
		</div>
	);
}

export default function ItemsEditor({ worldId, residents }: ItemsEditorProps) {
	const { data: items = [] } = useItemsQuery(worldId);
	const { data: facts = [] } = useWorldFactsQuery(worldId);
	const { data: archiveEntries = [] } = useArchiveEntriesQuery();
	const [collapsed, setCollapsed] = useState(true);
	const [adding, setAdding] = useState(false);

	return (
		<Accordion label="ITEMS" collapsed={collapsed} onToggle={() => setCollapsed((current) => !current)} actions={<span className="text-fg-3 text-xs">{items.length} ITEM{items.length === 1 ? '' : 'S'}</span>}>
			<div className="space-y-2">
				{items.length === 0 && !adding && (
					<div className="border border-dashed border-line-1 px-4 py-6 text-center">
						<p className="text-fg-2 text-sm">No items yet</p>
						<p className="text-fg-3 text-xs mt-1">Items are what characters carry, trade and find in this world.</p>
					</div>
				)}
				{items.map((item) => (
					<ItemRow key={item.id} worldId={worldId} item={item} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} />
				))}
				{adding ? (
					<NewItem worldId={worldId} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} onCancel={() => setAdding(false)} onCreated={() => setAdding(false)} />
				) : (
					<button type="button" onClick={() => setAdding(true)} className="w-full border border-dashed border-line-1 px-3 py-2 text-[0.7rem] tracking-[0.1em] text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer">
						+ NEW ITEM
					</button>
				)}
			</div>
		</Accordion>
	);
}
