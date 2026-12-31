import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson, toFormData } from '../../../utils/api.js';
import { previewUrlOf } from '../../../utils/imagePreview.js';
import { reportChange } from '../../../utils/reportChange.js';
import Accordion from '../../common/Accordion.jsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.jsx';
import { FormActions } from '../../common/FormButtons.jsx';
import NumberField from '../../common/fields/NumberField.jsx';
import SelectField, { GroupedSelect } from '../../common/fields/SelectField.jsx';
import TextAreaField from '../../common/fields/TextAreaField.jsx';
import TextField from '../../common/fields/TextField.jsx';
import Toggle from '../../common/fields/Toggle.jsx';
import FactSelect from '../facts/FactSelect.jsx';
import ItemListField from './ItemListField.jsx';
import ItemThumb from './ItemThumb.jsx';
import UnlimitedAmountInput from './UnlimitedAmountInput.jsx';
import { ImageUploadField } from '../../common/fields/UploadFields.jsx';
import SoundUploadField from './SoundUploadField.jsx';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.js';

const NEW_ITEM = { name: '', description: '', basePrice: null, contents: '', useRequirement: '', consumedOnUse: false, releasesCredits: 0, releasesItems: [], revealsFactId: null, stateEntryId: null, offeredByAssistantId: null };
const HINT = 'normal-case text-fg-3';

function toDraft(item) {
	return { ...NEW_ITEM, ...item, contents: item.contents ?? '', useRequirement: item.useRequirement ?? '', releasesItems: item.releasesItems ?? [] };
}

function toPayload(draft) {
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

const isComplete = (draft) => draft.name.trim() !== '' && draft.description.trim() !== '';

const uploadImage = async (worldId, item, image) => ensureOk(await api.postForm(route('worlds.items.image.card.store', { world: worldId, item: item.id }), toFormData({ image })));
const uploadSound = async (worldId, item, sound) => ensureOk(await api.postForm(route('worlds.items.sound.store', { world: worldId, item: item.id }), toFormData({ sound })));

function ItemFields({ draft, setDraft, items, facts, archiveEntries, residents, itemId }) {
	const set = (field) => (value) => setDraft((current) => ({ ...current, [field]: value }));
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

function ItemRow({ worldId, item, items, facts, archiveEntries, residents, onChanged, addToast }) {
	const [collapsed, setCollapsed] = useState(true);
	const [draft, setDraft] = useState(toDraft(item));
	const [previous, setPrevious] = useState(item);
	const [isSaving, setIsSaving] = useState(false);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [isUploading, setIsUploading] = useState(false);
	const [isUploadingSound, setIsUploadingSound] = useState(false);
	const itemSound = item.soundUrl ? { url: item.soundUrl, hash: item.soundHash } : null;

	if (previous !== item) {
		setPrevious(item);
		setDraft(toDraft(item));
	}

	const dirty = JSON.stringify(toPayload(draft)) !== JSON.stringify(toPayload(toDraft(item)));

	const itemUrl = (action) => route(`worlds.items.${action}`, { world: worldId, item: item.id });
	const change = (messages, send) => reportChange(addToast, messages, async () => {
		await send();
		await onChanged();
	});

	const save = () => change({ success: 'Item saved', failure: 'Failed to save item', setIsBusy: setIsSaving }, async () => ensureOk(await api.patch(itemUrl('update'), toPayload(draft))));
	const remove = () => change({ success: `${item.name} deleted`, failure: 'Failed to delete item' }, async () => {
		setConfirmingDelete(false);
		await ensureOk(await api.delete(itemUrl('destroy')));
	});
	const changeImage = (file) => change({ failure: 'Failed to upload image', setIsBusy: setIsUploading }, () => uploadImage(worldId, item, file));
	const changeSound = (file) => change({ failure: 'Failed to upload sound', setIsBusy: setIsUploadingSound }, () => uploadSound(worldId, item, file));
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
					<ImageUploadField label="Image" hint="optional, shown in inventories" previewUrl={item.cardImageUrl} isUploading={isUploading} onUpload={changeImage} />
					<SoundUploadField sound={itemSound} isUploading={isUploadingSound} onPick={changeSound} onRemove={removeSound} onError={(message) => addToast(message, 'error')} />
				</div>
				<div className="flex-1 min-w-0">
					<ItemFields draft={draft} setDraft={setDraft} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} itemId={item.id} />
				</div>
			</div>
			<FormActions saveLabel={isSaving ? 'SAVING...' : 'SAVE ITEM'} canSave={dirty && !isSaving && isComplete(draft)} onSave={save} />
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete item"
					message={item.usage > 0
						? `Delete "${item.name}"? It is used in ${item.usage} place${item.usage === 1 ? '' : 's'}: it will be removed from every inventory, starting inventory and activity that names it.`
						: `Delete "${item.name}"?`}
					onConfirm={remove}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</Accordion>
	);
}

function NewItem({ worldId, items, facts, archiveEntries, residents, onCreated, onCancel, addToast }) {
	const [draft, setDraft] = useState(NEW_ITEM);
	const [isSaving, setIsSaving] = useState(false);
	const [image, setImage] = useState(null);
	const [sound, setSound] = useState(null);

	const create = () => reportChange(addToast, { failure: 'Failed to create item', setIsBusy: setIsSaving }, async () => {
		const item = await readJson(await api.post(route('worlds.items.store', { world: worldId }), toPayload(draft)));
		addToast(`${item.name} created`, 'success');
		if (image) await reportChange(addToast, { failure: `${item.name} was created, but its image failed to upload` }, () => uploadImage(worldId, item, image.file));
		if (sound) await reportChange(addToast, { failure: `${item.name} was created, but its sound failed to upload` }, () => uploadSound(worldId, item, sound.file));
		await onCreated();
	});

	return (
		<div className="border border-accent/40 bg-accent/5 p-4 space-y-3 hud-enter-fade">
			<p className="text-accent text-[0.65rem] tracking-[0.15em]">NEW ITEM</p>
			<div className="flex gap-5 items-start">
				<div className="space-y-4">
					<ImageUploadField label="Image" hint="optional" previewUrl={image?.previewUrl ?? null} onUpload={(file) => setImage({ file, previewUrl: previewUrlOf(file) })} />
					<SoundUploadField sound={sound} isUploading={false} onPick={(file) => setSound({ file, previewUrl: URL.createObjectURL(file) })} onRemove={() => setSound(null)} onError={(message) => addToast(message, 'error')} />
				</div>
				<div className="flex-1 min-w-0">
					<ItemFields draft={draft} setDraft={setDraft} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} itemId={null} />
				</div>
			</div>
			<FormActions saveLabel={isSaving ? 'CREATING...' : 'CREATE ITEM'} canSave={!isSaving && isComplete(draft)} onSave={create} onCancel={onCancel} />
		</div>
	);
}

export default function ItemsEditor({ worldId, items, facts = [], archiveEntries = [], residents = [], onItemsChange, addToast }) {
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
					<ItemRow key={item.id} worldId={worldId} item={item} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} onChanged={onItemsChange} addToast={addToast} />
				))}
				{adding ? (
					<NewItem worldId={worldId} items={items} facts={facts} archiveEntries={archiveEntries} residents={residents} addToast={addToast} onCancel={() => setAdding(false)} onCreated={async () => { setAdding(false); await onItemsChange(); }} />
				) : (
					<button type="button" onClick={() => setAdding(true)} className="w-full border border-dashed border-line-1 px-3 py-2 text-[0.7rem] tracking-[0.1em] text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer">
						+ NEW ITEM
					</button>
				)}
			</div>
		</Accordion>
	);
}
