import { useMemo, useState } from 'react';
import { route } from 'ziggy-js';
import { Square, SquareCheck } from 'lucide-react';
import { api, ensureOk, readJson } from '../../../utils/api.js';
import { reportChange } from '../../../utils/reportChange.js';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.js';
import Accordion from '../../common/Accordion.jsx';
import ConfirmationModal from '../../common/ConfirmationModal.jsx';
import { FormActions } from '../../common/FormButtons.jsx';
import NumberField from '../../common/fields/NumberField.jsx';
import SelectField from '../../common/fields/SelectField.jsx';
import TextAreaField from '../../common/fields/TextAreaField.jsx';
import TextField from '../../common/fields/TextField.jsx';
import useServerData from '../../../hooks/useServerData.js';
import { parseZoneAccess } from '../navigation/zoneAccess.js';
import { behaviorSettingsText, parseBehaviorSettings, withGreetOnArrival } from './behaviorSettings.js';
import StartingInventoryEditor from '../inventory/StartingInventoryEditor.jsx';
import ResidentFactsEditor from '../facts/ResidentFactsEditor.jsx';

const NO_CANDIDATES = { assistants: [], npcs: [] };
const DEFAULT_PLACEMENT = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, behavior: 'stationary', behaviorSettings: null, openingMessage: '', customPrompt: '', publicDescription: '', zoneAccess: null };
const ZONE_ACCESS_EXAMPLE = '{ "tags": ["deprecated"], "zones": ["mona-house"] }';
const BEHAVIOR_SETTINGS_EXAMPLE = '{ "homeSpot": { "spotId": "toll-booth-stool", "activityId": "man-the-toll-booth" } }';

function isEligible(candidate) {
	return candidate.portrait_type === 'avatar3d' && !!candidate.vrm_url;
}

function radiansToDegrees(radians) {
	return Math.round((radians * 180) / Math.PI * 100) / 100;
}

function zoneAccessText(zoneAccess) {
	const tags = zoneAccess?.tags ?? [];
	const zones = zoneAccess?.zones ?? [];
	return tags.length === 0 && zones.length === 0 ? '' : JSON.stringify({ tags, zones });
}

function toDraft(placement) {
	return {
		position: placement.position,
		facing: radiansToDegrees(placement.rotation?.y ?? 0),
		behavior: placement.behavior,
		behaviorSettings: behaviorSettingsText(placement.behaviorSettings),
		openingMessage: placement.openingMessage ?? '',
		customPrompt: placement.customPrompt ?? '',
		publicDescription: placement.publicDescription ?? '',
		zoneAccess: zoneAccessText(placement.zoneAccess),
	};
}

function toPlacement({ facing, zoneAccess, behaviorSettings, ...draft }) {
	return { ...draft, rotation: { x: 0, y: (facing * Math.PI) / 180, z: 0 }, zoneAccess: parseZoneAccess(zoneAccess).zoneAccess, behaviorSettings: parseBehaviorSettings(behaviorSettings).behaviorSettings };
}

async function loadCandidates() {
	const [assistants, npcs] = await Promise.all(['assistants.index', 'npcs.index'].map(async (name) => readJson(await api.get(route(name)))));
	return { assistants, npcs };
}

function AvailableRow({ name, onAdd }) {
	return (
		<button type="button" onClick={onAdd} className="group w-full flex items-center justify-between border border-line-1 p-3 text-left transition-colors hover:border-accent/50 hover:bg-bg-1 cursor-pointer">
			<span className="text-fg-1 text-sm">{name}</span>
			<Square size={18} className="text-fg-3 transition-colors group-hover:text-success" />
		</button>
	);
}

function OtherRegionRow({ name, regionName, onMove }) {
	const [confirming, setConfirming] = useState(false);

	return (
		<div className="w-full flex items-center justify-between gap-3 border border-line-1 p-3 opacity-50">
			<div>
				<p className="text-fg-1 text-sm">{name}</p>
				<p className="text-fg-3 text-[0.65rem] tracking-[0.1em]">resident of {regionName}</p>
			</div>
			<button type="button" onClick={() => setConfirming(true)} className="text-info text-[0.65rem] tracking-[0.1em] shrink-0 cursor-pointer hover:text-fg-1 transition-colors">
				MOVE TO THIS REGION
			</button>
			{confirming && (
				<ConfirmationModal
					title="Move resident"
					message={`Move ${name} from ${regionName} to this region? Their placement is reset. Sessions that already exist keep them where they are.`}
					options={[{ label: 'MOVE', value: 'confirm' }, { label: 'CANCEL', value: 'cancel', cancel: true }]}
					onSelect={(selected) => { setConfirming(false); if (selected === 'confirm') onMove(); }}
				/>
			)}
		</div>
	);
}

function PlacementFields({ draft, setDraft, zoneAccessError, behaviorSettingsError, privateZones }) {
	const set = (field) => (value) => setDraft((current) => ({ ...current, [field]: value }));

	return (
		<>
			<div>
				<p className={FIELD_LABEL}>Spawn Position <span className="normal-case text-fg-3">(from the room origin)</span></p>
				<div className="grid grid-cols-3 gap-2">
					{['x', 'y', 'z'].map((axis) => (
						<NumberField key={axis} label={axis.toUpperCase()} value={draft.position[axis]} onChange={(value) => set('position')({ ...draft.position, [axis]: value ?? 0 })} />
					))}
				</div>
			</div>
			<div className="grid grid-cols-3 gap-2">
				<NumberField label="Facing" hint="(degrees)" value={draft.facing} onChange={(value) => set('facing')(value ?? 0)} />
			</div>
			<SelectField label="Behavior" value={draft.behavior} onChange={set('behavior')}>
				<option value="stationary">Stationary</option>
				<option value="roam">Roam</option>
				<option value="autonomous">Autonomous</option>
				<option value="route">Route</option>
			</SelectField>
			<div>
				<TextAreaField
					label="Behavior Settings"
					hint="(JSON: homeSpot, route stops, the area they keep to, decisionSeconds, makesItemsAt: the activities during which they make items)"
					value={draft.behaviorSettings}
					onChange={set('behaviorSettings')}
					placeholder={BEHAVIOR_SETTINGS_EXAMPLE}
					spellCheck={false}
					monospace
				/>
				{behaviorSettingsError && <p className="text-danger text-xs mt-1">{behaviorSettingsError}</p>}
			</div>
			<label className="flex items-center gap-2 text-fg-2 text-sm cursor-pointer">
				<input
					type="checkbox"
					checked={parseBehaviorSettings(draft.behaviorSettings).behaviorSettings?.greetOnArrival === true}
					disabled={behaviorSettingsError !== null}
					onChange={(event) => set('behaviorSettings')(withGreetOnArrival(draft.behaviorSettings, event.target.checked))}
				/>
				<span>Greet on arrival <span className="normal-case text-fg-3">(opens a conversation when a session begins)</span></span>
			</label>
			<TextAreaField label="Opening Message" hint="(overrides the default greeting, only in this world)" value={draft.openingMessage} onChange={set('openingMessage')} rows={2} />
			<TextAreaField label="Custom Prompt" hint="(added on top of this world's own context, only for this resident)" value={draft.customPrompt} onChange={set('customPrompt')} />
			<TextField label="What Others Know" hint="(a short line the other residents of this region know about them; leave empty to keep them unknown)" value={draft.publicDescription} onChange={set('publicDescription')} maxLength={255} />
			<div>
				<TextAreaField
					label="Zone Access"
					hint="(JSON: the groups they belong to and the private places they may enter on their own)"
					value={draft.zoneAccess}
					onChange={set('zoneAccess')}
					placeholder={ZONE_ACCESS_EXAMPLE}
					rows={2}
					spellCheck={false}
					monospace
				/>
				{zoneAccessError && <p className="text-danger text-xs mt-1">{zoneAccessError}</p>}
				{privateZones.length > 0 && (
					<p className="text-fg-3 text-xs mt-1">
						Private places: {privateZones.map((zone) => `${zone.id}${zone.accessTags?.length ? ` (${zone.accessTags.join(', ')})` : ''}${zone.secret ? ' [secret]' : ''}`).join(', ')}
					</p>
				)}
			</div>
		</>
	);
}

function PlacedResident({ worldId, name, resident, otherResidents, privateZones, inventoryConfig, onSave, onRemove, addToast }) {
	const [collapsed, setCollapsed] = useState(true);
	const [removingFacts, setRemovingFacts] = useState(null);
	const [draft, setDraft] = useState(() => toDraft(resident));
	const [isSaving, setIsSaving] = useState(false);

	const isDirty = JSON.stringify(toPlacement(draft)) !== JSON.stringify(toPlacement(toDraft(resident)));
	const zoneAccessError = parseZoneAccess(draft.zoneAccess).error;
	const behaviorSettingsError = parseBehaviorSettings(draft.behaviorSettings).error;

	const save = async () => {
		setIsSaving(true);
		await onSave(toPlacement(draft));
		setIsSaving(false);
	};

	const requestRemove = () => reportChange(addToast, { failure: 'Unable to check their facts' }, async () => {
		const { facts } = await readJson(await api.get(route('worlds.residents.facts.index', { world: worldId, resident: resident.id })));
		if (facts.length === 0) return onRemove();
		setRemovingFacts({ count: facts.length, sessions: facts.reduce((total, fact) => total + fact.usage, 0) });
	});

	return (
		<>
			<Accordion
				title={name}
				collapsed={collapsed}
				onToggle={() => setCollapsed((current) => !current)}
				actions={<button type="button" onClick={requestRemove} aria-label="Remove resident" className="text-success cursor-pointer hover:text-danger transition-colors"><SquareCheck size={18} /></button>}
				className="bg-success/5"
			>
				<PlacementFields draft={draft} setDraft={setDraft} zoneAccessError={zoneAccessError} behaviorSettingsError={behaviorSettingsError} privateZones={privateZones} />
				<FormActions saveLabel={isSaving ? 'SAVING...' : 'SAVE'} canSave={isDirty && !isSaving && !zoneAccessError && !behaviorSettingsError} onSave={save} />
				<div className="border-t border-line-1 pt-4">
					<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] mb-3">STARTING INVENTORY <span className="normal-case tracking-normal">— items marked for sale make them a vendor</span></p>
					<StartingInventoryEditor
						items={inventoryConfig.items}
						value={inventoryConfig.starting.residents[resident.id]}
						allowUnlimited
						holdsCredits={false}
						flag="forSale"
						flagLabel="For sale"
						saveLabel="SAVE STARTING INVENTORY"
						onSave={(inventory) => inventoryConfig.saveStarting('worlds.starting-inventories.residents.update', { resident: resident.id }, inventory, (current, saved) => ({ ...current, residents: { ...current.residents, [resident.id]: saved } }))}
					/>
				</div>
				<div className="border-t border-line-1 pt-4">
					<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] mb-3">FACTS <span className="normal-case tracking-normal">— secrets they share in character when the moment is right</span></p>
					<ResidentFactsEditor worldId={worldId} resident={resident} otherResidents={otherResidents} onFactsChange={inventoryConfig.reloadItems} addToast={addToast} />
				</div>
			</Accordion>
			{removingFacts && (
				<ConfirmationModal
					title="Remove resident"
					message={`${name} holds ${removingFacts.count} fact${removingFacts.count === 1 ? '' : 's'}${removingFacts.sessions > 0 ? `, known in ${removingFacts.sessions} session${removingFacts.sessions === 1 ? '' : 's'}` : ''}. Removing them deletes their facts too.`}
					options={[{ label: 'REMOVE', value: 'confirm' }, { label: 'CANCEL', value: 'cancel', cancel: true }]}
					onSelect={(selected) => { setRemovingFacts(null); if (selected === 'confirm') void onRemove(); }}
				/>
			)}
		</>
	);
}

/** Who lives in a region: every assistant and NPC that can, to add, move here, configure or remove. */
export default function WorldResidentsEditor({ worldId, region, residents, regionNames, inventoryConfig, onResidentsChange, addToast }) {
	const [collapsed, setCollapsed] = useState(false);
	const { data: candidates, isLoading } = useServerData(loadCandidates, { initial: NO_CANDIDATES, failure: 'Failed to load eligible residents', addToast });
	const residentsByAssistantId = useMemo(() => new Map(residents.map((resident) => [resident.assistant.id, resident])), [residents]);
	const privateZones = useMemo(() => (region.layout?.zones ?? []).filter((zone) => zone.private), [region.layout]);
	const regionResidentCount = residents.filter((resident) => resident.regionId === region.id).length;

	const urlFor = (action, assistant) => route(`worlds.regions.residents.${action}`, { world: worldId, region: region.id, assistant: assistant.id });
	const replaceResident = (resident) => onResidentsChange((current) => [...current.filter((item) => item.assistant.id !== resident.assistant.id), resident]);

	const place = (assistant, placement) => reportChange(addToast, { failure: 'Unable to save resident' }, async () => replaceResident(await readJson(await api.put(urlFor('upsert', assistant), placement))));
	const move = (assistant) => reportChange(addToast, { failure: 'Unable to move resident' }, async () => replaceResident(await readJson(await api.post(urlFor('move', assistant)))));
	const remove = (resident) => reportChange(addToast, { failure: 'Unable to remove resident' }, async () => {
		await ensureOk(await api.delete(urlFor('destroy', resident.assistant)));
		onResidentsChange((current) => current.filter((item) => item.id !== resident.id));
	});

	const rowFor = (candidate) => {
		const resident = residentsByAssistantId.get(candidate.id);
		if (!resident) return <AvailableRow key={candidate.id} name={candidate.name} onAdd={() => place(candidate, DEFAULT_PLACEMENT)} />;
		if (resident.regionId !== region.id) {
			return <OtherRegionRow key={candidate.id} name={candidate.name} regionName={regionNames.get(resident.regionId) ?? 'another region'} onMove={() => move(candidate)} />;
		}
		return (
			<PlacedResident
				key={candidate.id}
				worldId={worldId}
				name={candidate.name}
				resident={resident}
				otherResidents={residents.filter((other) => other.id !== resident.id)}
				privateZones={privateZones}
				inventoryConfig={inventoryConfig}
				onSave={(placement) => place(candidate, placement)}
				onRemove={() => remove(resident)}
				addToast={addToast}
			/>
		);
	};

	const kinds = [{ label: 'Assistants', of: candidates.assistants }, { label: 'NPCs', of: candidates.npcs }]
		.map(({ label, of }) => ({ label, shown: of.filter((candidate) => isEligible(candidate) || residentsByAssistantId.has(candidate.id)) }))
		.filter(({ shown }) => shown.length > 0);

	return (
		<Accordion
			label="RESIDENTS"
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			actions={<span className="text-fg-3 text-xs">{regionResidentCount} RESIDENT{regionResidentCount === 1 ? '' : 'S'}</span>}
		>
			<div className="space-y-4">
				{isLoading && <p className="text-fg-3 text-xs">Loading eligible characters...</p>}
				{kinds.map(({ label, shown }) => (
					<div key={label} className="space-y-2">
						<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">{label}</p>
						<div className="ml-4 border-l border-line-1 pl-3 space-y-2">{shown.map(rowFor)}</div>
					</div>
				))}
			</div>
		</Accordion>
	);
}
