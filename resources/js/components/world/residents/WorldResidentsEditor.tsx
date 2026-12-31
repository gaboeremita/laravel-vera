import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Square, SquareCheck } from 'lucide-react';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.ts';
import Accordion from '../../common/Accordion.tsx';
import ConfirmationModal from '../../common/ConfirmationModal.tsx';
import { FormActions } from '../../common/FormButtons.tsx';
import NumberField from '../../common/fields/NumberField.tsx';
import SelectField from '../../common/fields/SelectField.tsx';
import TextAreaField from '../../common/fields/TextAreaField.tsx';
import TextField from '../../common/fields/TextField.tsx';
import { parseZoneAccess } from '../navigation/zoneAccess.ts';
import { behaviorSettingsText, parseBehaviorSettings, withGreetOnArrival } from './behaviorSettings.ts';
import StartingInventoryEditor from '../inventory/StartingInventoryEditor.tsx';
import ResidentFactsEditor from '../facts/ResidentFactsEditor.tsx';
import { useAssistantsQuery, useNpcsQuery } from '../../../store/assistants.ts';
import { useLazyResidentFactsQuery } from '../../../store/world/facts.ts';
import { useItemsQuery } from '../../../store/world/items.ts';
import { useMoveResidentMutation, usePlaceResidentMutation, useRemoveResidentMutation } from '../../../store/world/residents.ts';
import { startingInventoryOf, useStartingInventoriesQuery } from '../../../store/world/startingInventories.ts';
import type { AssistantSummary } from '../../../store/assistants.ts';
import type { Placement } from '../../../store/world/residents.ts';
import type { StartingInventories } from '../../../store/world/startingInventories.ts';
import type { InventoryHolder, Item, Point, Region, Resident, ResidentBehavior, Zone, ZoneAccess } from '../../../types/world.ts';

/** A placement as the fields edit it: the facing in degrees, and the settings as JSON text. */
interface PlacementDraft {
	position: Point;
	facing: number;
	behavior: ResidentBehavior;
	behaviorSettings: string;
	openingMessage: string;
	customPrompt: string;
	publicDescription: string;
	zoneAccess: string;
}

interface OtherRegionRowProps {
	name: string;
	regionName: string;
	onMove: () => void;
}

interface PlacementFieldsProps {
	draft: PlacementDraft;
	setDraft: Dispatch<SetStateAction<PlacementDraft>>;
	zoneAccessError: string | null;
	behaviorSettingsError: string | null;
	privateZones: Zone[];
}

interface PlacedResidentProps {
	worldId: number;
	name: string;
	resident: Resident;
	otherResidents: Resident[];
	privateZones: Zone[];
	items: Item[];
	starting: StartingInventories | undefined;
}

interface WorldResidentsEditorProps {
	worldId: number;
	region: Region;
	residents: Resident[];
	regionNames: Map<number, string>;
}

const DEFAULT_PLACEMENT: Placement = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, behavior: 'stationary', behaviorSettings: null, openingMessage: '', customPrompt: '', publicDescription: '', zoneAccess: null };
const ZONE_ACCESS_EXAMPLE = '{ "tags": ["deprecated"], "zones": ["mona-house"] }';
const BEHAVIOR_SETTINGS_EXAMPLE = '{ "homeSpot": { "spotId": "toll-booth-stool", "activityId": "man-the-toll-booth" } }';

function isEligible(candidate: AssistantSummary) {
	return candidate.portrait_type === 'avatar3d' && !!candidate.vrm_url;
}

function radiansToDegrees(radians: number) {
	return Math.round((radians * 180) / Math.PI * 100) / 100;
}

function zoneAccessText(zoneAccess: ZoneAccess | null) {
	const tags = zoneAccess?.tags ?? [];
	const zones = zoneAccess?.zones ?? [];
	return tags.length === 0 && zones.length === 0 ? '' : JSON.stringify({ tags, zones });
}

function toDraft(placement: Resident): PlacementDraft {
	return {
		position: placement.position ?? DEFAULT_PLACEMENT.position,
		facing: radiansToDegrees(placement.rotation?.y ?? 0),
		behavior: placement.behavior,
		behaviorSettings: behaviorSettingsText(placement.behaviorSettings),
		openingMessage: placement.openingMessage ?? '',
		customPrompt: placement.customPrompt ?? '',
		publicDescription: placement.publicDescription ?? '',
		zoneAccess: zoneAccessText(placement.zoneAccess),
	};
}

function toPlacement({ facing, zoneAccess, behaviorSettings, ...draft }: PlacementDraft): Placement {
	return { ...draft, rotation: { x: 0, y: (facing * Math.PI) / 180, z: 0 }, zoneAccess: parseZoneAccess(zoneAccess).zoneAccess, behaviorSettings: parseBehaviorSettings(behaviorSettings).behaviorSettings };
}

function AvailableRow({ name, onAdd }: { name: string; onAdd: () => void }) {
	return (
		<button type="button" onClick={onAdd} className="group w-full flex items-center justify-between border border-line-1 p-3 text-left transition-colors hover:border-accent/50 hover:bg-bg-1 cursor-pointer">
			<span className="text-fg-1 text-sm">{name}</span>
			<Square size={18} className="text-fg-3 transition-colors group-hover:text-success" />
		</button>
	);
}

function OtherRegionRow({ name, regionName, onMove }: OtherRegionRowProps) {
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

function PlacementFields({ draft, setDraft, zoneAccessError, behaviorSettingsError, privateZones }: PlacementFieldsProps) {
	const set = <Field extends keyof PlacementDraft>(field: Field) => (value: PlacementDraft[Field]) => setDraft((current) => ({ ...current, [field]: value }));

	return (
		<>
			<div>
				<p className={FIELD_LABEL}>Spawn Position <span className="normal-case text-fg-3">(from the room origin)</span></p>
				<div className="grid grid-cols-3 gap-2">
					{(['x', 'y', 'z'] as const).map((axis) => (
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

function PlacedResident({ worldId, name, resident, otherResidents, privateZones, items, starting }: PlacedResidentProps) {
	const [collapsed, setCollapsed] = useState(true);
	const [removingFacts, setRemovingFacts] = useState<{ count: number; sessions: number } | null>(null);
	const [draft, setDraft] = useState(() => toDraft(resident));
	const holder: InventoryHolder = { type: 'resident', residentId: resident.id };
	const [placeResident, { isLoading: isSaving }] = usePlaceResidentMutation();
	const [removeResident] = useRemoveResidentMutation();
	const [readFacts] = useLazyResidentFactsQuery();
	const inRegion = { worldId, regionId: resident.regionId, assistantId: resident.assistant.id };

	const isDirty = JSON.stringify(toPlacement(draft)) !== JSON.stringify(toPlacement(toDraft(resident)));
	const zoneAccessError = parseZoneAccess(draft.zoneAccess).error;
	const behaviorSettingsError = parseBehaviorSettings(draft.behaviorSettings).error;

	const remove = () => void removeResident(inRegion);
	const requestRemove = async () => {
		const { data } = await readFacts({ worldId, residentId: resident.id });
		if (!data) return;
		if (data.facts.length === 0) remove();
		else setRemovingFacts({ count: data.facts.length, sessions: data.facts.reduce((total, fact) => total + fact.usage, 0) });
	};

	return (
		<>
			<Accordion
				title={name}
				collapsed={collapsed}
				onToggle={() => setCollapsed((current) => !current)}
				actions={<button type="button" onClick={() => void requestRemove()} aria-label="Remove resident" className="text-success cursor-pointer hover:text-danger transition-colors"><SquareCheck size={18} /></button>}
				className="bg-success/5"
			>
				<PlacementFields draft={draft} setDraft={setDraft} zoneAccessError={zoneAccessError} behaviorSettingsError={behaviorSettingsError} privateZones={privateZones} />
				<FormActions saveLabel={isSaving ? 'SAVING...' : 'SAVE'} canSave={isDirty && !isSaving && !zoneAccessError && !behaviorSettingsError} onSave={() => void placeResident({ ...inRegion, placement: toPlacement(draft) })} />
				<div className="border-t border-line-1 pt-4">
					<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] mb-3">STARTING INVENTORY <span className="normal-case tracking-normal">— items marked for sale make them a vendor</span></p>
					<StartingInventoryEditor worldId={worldId} holder={holder} items={items} value={startingInventoryOf(starting, holder)} />
				</div>
				<div className="border-t border-line-1 pt-4">
					<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] mb-3">FACTS <span className="normal-case tracking-normal">— secrets they share in character when the moment is right</span></p>
					<ResidentFactsEditor worldId={worldId} resident={resident} otherResidents={otherResidents} />
				</div>
			</Accordion>
			{removingFacts && (
				<ConfirmationModal
					title="Remove resident"
					message={`${name} holds ${removingFacts.count} fact${removingFacts.count === 1 ? '' : 's'}${removingFacts.sessions > 0 ? `, known in ${removingFacts.sessions} session${removingFacts.sessions === 1 ? '' : 's'}` : ''}. Removing them deletes their facts too.`}
					options={[{ label: 'REMOVE', value: 'confirm' }, { label: 'CANCEL', value: 'cancel', cancel: true }]}
					onSelect={(selected) => { setRemovingFacts(null); if (selected === 'confirm') remove(); }}
				/>
			)}
		</>
	);
}

/** Who lives in a region: every assistant and NPC that can, to add, move here, configure or remove. */
export default function WorldResidentsEditor({ worldId, region, residents, regionNames }: WorldResidentsEditorProps) {
	const [collapsed, setCollapsed] = useState(false);
	const { data: assistants = [], isLoading: isLoadingAssistants } = useAssistantsQuery();
	const { data: npcs = [], isLoading: isLoadingNpcs } = useNpcsQuery();
	const { data: items = [] } = useItemsQuery(worldId);
	const { data: starting } = useStartingInventoriesQuery(worldId);
	const [placeResident] = usePlaceResidentMutation();
	const [moveResident] = useMoveResidentMutation();
	const residentsByAssistantId = useMemo(() => new Map(residents.map((resident) => [resident.assistant.id, resident])), [residents]);
	const privateZones = useMemo(() => (region.layout?.zones ?? []).filter((zone) => zone.private), [region.layout]);
	const regionResidentCount = residents.filter((resident) => resident.regionId === region.id).length;

	const rowFor = (candidate: AssistantSummary) => {
		const resident = residentsByAssistantId.get(candidate.id);
		if (!resident) return <AvailableRow key={candidate.id} name={candidate.name} onAdd={() => void placeResident({ worldId, regionId: region.id, assistantId: candidate.id, placement: DEFAULT_PLACEMENT })} />;
		if (resident.regionId !== region.id) {
			return <OtherRegionRow key={candidate.id} name={candidate.name} regionName={regionNames.get(resident.regionId) ?? 'another region'} onMove={() => void moveResident({ worldId, regionId: region.id, assistantId: candidate.id })} />;
		}
		return (
			<PlacedResident
				key={candidate.id}
				worldId={worldId}
				name={candidate.name}
				resident={resident}
				otherResidents={residents.filter((other) => other.id !== resident.id)}
				privateZones={privateZones}
				items={items}
				starting={starting}
			/>
		);
	};

	const kinds = [{ label: 'Assistants', of: assistants }, { label: 'NPCs', of: npcs }]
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
				{(isLoadingAssistants || isLoadingNpcs) && <p className="text-fg-3 text-xs">Loading eligible characters...</p>}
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
