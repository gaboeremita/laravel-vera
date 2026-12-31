import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson, toFormData } from '../../../utils/api.ts';
import { previewUrlOf } from '../../../utils/imagePreview.ts';
import { reportChange } from '../../../utils/reportChange.ts';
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
import { useAppDispatch } from '../../../store/hooks.ts';
import { toastShown } from '../../../store/toasts.ts';
import type { ArchiveEntryChoice } from '../../../hooks/world/useWorldInventoryConfig.ts';
import type { FactChoice, Item, Resident } from '../../../types/world.ts';

type ItemPayload = Omit<Item, 'id' | 'cardImageUrl' | 'soundUrl' | 'soundHash' | 'usage'>;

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
	onChanged: () => Promise<unknown>;
}

interface NewItemProps extends ItemLinks {
	worldId: number;
	onCreated: () => Promise<unknown>;
	onCancel: () => void;
}

interface ItemsEditorProps extends Partial<ItemLinks> {
	worldId: number;
	items: Item[];
	onItemsChange: () => Promise<unknown>;
}

/** A file to upload once the item exists. */
interface PickedFile {
	file: File;
	previewUrl: string;
}

const NEW_ITEM: ItemDraft = { name: '', description: '', basePrice: null, contents: '', useRequirement: '', consumedOnUse: false, releasesCredits: 0, releasesItems: [], revealsFactId: null, stateEntryId: null, offeredByAssistantId: null };
const HINT = 'normal-case text-fg-3';

function toDraft(item: Item): ItemDraft {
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

const uploadImage = async (worldId: number, item: Item, image: File) => ensureOk(await api.postForm(route('worlds.items.image.card.store', { world: worldId, item: item.id }), toFormData({ image })));
const uploadSound = async (worldId: number, item: Item, sound: File) => ensureOk(await api.postForm(route('worlds.items.sound.store', { world: worldId, item: item.id }), toFormData({ sound })));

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

function ItemRow({ worldId, item, items, facts, archiveEntries, residents, onChanged }: ItemRowProps) {
	const dispatch = useAppDispatch();
	const [collapsed, setCollapsed] = useState(true);
	const [draft, setDraft] = useState(toDraft(item));
	const [previous, setPrevious] = useState(item);
	const [isSaving, setIsSaving] = useState(false);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [isUploading, setIsUploading] = useState(false);
	const [isUploadingSound, setIsUploadingSound] = useState(false);
	const usage = item.usage ?? 0;
	const itemSound = item.soundUrl ? { url: item.soundUrl, hash: item.soundHash } : null;

	if (previous !== item) {
		setPrevious(item);
		setDraft(toDraft(item));
	}

	const dirty = JSON.stringify(toPayload(draft)) !== JSON.stringify(toPayload(toDraft(item)));

	const itemUrl = (action: 'update' | 'destroy' | 'sound.destroy') => route(`worlds.items.${action}`, { world: worldId, item: item.id });
	const change = (messages: Parameters<typeof reportChange>[0], send: () => Promise<void>) => dispatch(reportChange(messages, async () => {
		await send();
		await onChanged();
	}));

	const save = () => change({ success: 'Item saved', failure: 'Failed to save item', setIsBusy: setIsSaving }, async () => ensureOk(await api.patch(itemUrl('update'), toPayload(draft))));
	const remove = () => change({ success: `${item.name} deleted`, failure: 'Failed to delete item' }, async () => {
		setConfirmingDelete(false);
		await ensureOk(await api.delete(itemUrl('destroy')));
	});
	const changeImage = (file: File) => change({ failure: 'Failed to upload image', setIsBusy: setIsUploading }, () => uploadImage(worldId, item, file));
	const changeSound = (file: File) => change({ failure: 'Failed to upload sound', setIsBusy: setIsUploadingSound }, () => uploadSound(worldId, item, file));
	const removeSound = () => change({ failure: 'Failed to remove sound' }, async () => ensureOk(await api.delete(itemUrl('sound.destroy'))));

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
					<ImageUploadField label="Image" hint="optional, shown in inventories" previewUrl={item.cardImageUrl} isUploading={isUploading} onUpload={(file) => void changeImage(file)} />
					<SoundUploadField sound={itemSound} isUploading={isUploadingSound} onPick={(file) => void changeSound(file)} onRemove={() => void removeSound()} onError={(message) => dispatch(toastShown(message, 'error'))} />
				</div>
				<div className="flex-1 min-w-0">
					<ItemFields draft={draft} setDraft={setDraft} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} itemId={item.id} />
				</div>
			</div>
			<FormActions saveLabel={isSaving ? 'SAVING...' : 'SAVE ITEM'} canSave={dirty && !isSaving && isComplete(draft)} onSave={() => void save()} />
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete item"
					message={usage > 0
						? `Delete "${item.name}"? It is used in ${usage} place${usage === 1 ? '' : 's'}: it will be removed from every inventory, starting inventory and activity that names it.`
						: `Delete "${item.name}"?`}
					onConfirm={() => void remove()}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</Accordion>
	);
}

function NewItem({ worldId, items, facts, archiveEntries, residents, onCreated, onCancel }: NewItemProps) {
	const dispatch = useAppDispatch();
	const [draft, setDraft] = useState(NEW_ITEM);
	const [isSaving, setIsSaving] = useState(false);
	const [image, setImage] = useState<PickedFile | null>(null);
	const [sound, setSound] = useState<PickedFile | null>(null);

	const create = () => dispatch(reportChange({ failure: 'Failed to create item', setIsBusy: setIsSaving }, async () => {
		const item = await readJson<Item>(await api.post(route('worlds.items.store', { world: worldId }), toPayload(draft)));
		dispatch(toastShown(`${item.name} created`, 'success'));
		if (image) await dispatch(reportChange({ failure: `${item.name} was created, but its image failed to upload` }, () => uploadImage(worldId, item, image.file)));
		if (sound) await dispatch(reportChange({ failure: `${item.name} was created, but its sound failed to upload` }, () => uploadSound(worldId, item, sound.file)));
		await onCreated();
	}));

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

export default function ItemsEditor({ worldId, items, facts = [], archiveEntries = [], residents = [], onItemsChange }: ItemsEditorProps) {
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
					<ItemRow key={item.id} worldId={worldId} item={item} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} onChanged={onItemsChange} />
				))}
				{adding ? (
					<NewItem worldId={worldId} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} onCancel={() => setAdding(false)} onCreated={async () => { setAdding(false); await onItemsChange(); }} />
				) : (
					<button type="button" onClick={() => setAdding(true)} className="w-full border border-dashed border-line-1 px-3 py-2 text-[0.7rem] tracking-[0.1em] text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer">
						+ NEW ITEM
					</button>
				)}
			</div>
		</Accordion>
	);
}
