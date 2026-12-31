import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson, toFormData } from '../../../utils/api.ts';
import { failureReason, reportChange } from '../../../utils/reportChange.ts';
import { reportLayoutWarnings } from '../../../utils/world/layoutWarnings.ts';
import RegionForm from './RegionForm.tsx';
import RegionPassagesEditor from './RegionPassagesEditor.tsx';
import WorldImagesEditor from '../WorldImagesEditor.tsx';
import WorldTrackEditor from '../WorldTrackEditor.tsx';
import WorldResidentsEditor from '../residents/WorldResidentsEditor.tsx';
import RegionObjectsEditor from './RegionObjectsEditor.tsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.tsx';
import type { AddToast } from '../../../hooks/useToast.ts';
import type { WorldInventoryConfig } from '../../../hooks/world/useWorldInventoryConfig.ts';
import type { Region, RegionSettings, RegionSummary, Resident, World } from '../../../types/world.ts';
import type { LayoutWarning } from '../../../utils/world/layoutWarnings.ts';
import type { RegionDraft } from './RegionForm.tsx';

interface SavedRegion extends Region {
	settings: RegionSettings;
}

/** What the server answers when a region is saved. */
interface SaveRegionResponse extends Region {
	layoutWarnings: LayoutWarning[];
	removedLinks?: string[];
}

interface RegionsTabProps {
	world: Pick<World, 'id' | 'spawnRegionId' | 'spawnPassageId'> & { regions: RegionSummary[]; residents: Resident[] };
	inventoryConfig: WorldInventoryConfig;
	onWorldReload: () => Promise<unknown>;
	onResidentsChange: (change: (residents: Resident[]) => Resident[]) => void;
	addToast: AddToast;
}

interface RegionEditorProps extends RegionsTabProps {
	/** Null for a region that isn't saved yet. */
	regionId: number | null;
	onSaved: (regionId: number) => Promise<void>;
	onDeleted: () => Promise<void>;
}

const NEW_REGION: RegionDraft = { name: '', slug: '', description: '', assistantContextPrompt: '', npcContextPrompt: '', settings: { theme: 'default' } };

const toValue = (region: Region): SavedRegion => ({ ...region, settings: region.settings ?? NEW_REGION.settings });

function hasWarning(region: RegionSummary) {
	return region.warnings.noPassages || region.warnings.unlinkedPassages > 0;
}

const fetchRegion = async (worldId: number, regionId: number) => readJson<Region>(await api.get(route('worlds.regions.show', { world: worldId, region: regionId })));

function RegionEditor({ world, inventoryConfig, regionId, onSaved, onDeleted, onWorldReload, onResidentsChange, addToast }: RegionEditorProps) {
	const [value, setValue] = useState<RegionDraft | SavedRegion | null>(regionId === null ? NEW_REGION : null);
	const [environment, setEnvironment] = useState<File | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [confirmingDelete, setConfirmingDelete] = useState(false);

	useEffect(() => {
		if (regionId === null) return undefined;
		let isCurrent = true;
		const load = async () => {
			try {
				const region = await fetchRegion(world.id, regionId);
				if (isCurrent) setValue(toValue(region));
			} catch (error) {
				if (isCurrent) addToast(failureReason(error, 'Failed to load region'), 'error');
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [addToast, regionId, world.id]);

	const reloadTerms = () => reportChange(addToast, { failure: 'Failed to reload region' }, async () => {
		if (regionId === null) return;
		const { activityTerms } = await fetchRegion(world.id, regionId);
		setValue((current) => current && { ...current, activityTerms });
	});

	const save = () => reportChange(addToast, { success: 'Region saved', failure: 'Failed to save region', setIsBusy: setIsSaving }, async () => {
		if (!value) return;
		const { name, slug, description, assistantContextPrompt, npcContextPrompt, settings } = value;
		const form = toFormData({ name, slug, description, assistantContextPrompt, npcContextPrompt, settings: JSON.stringify(settings), environment });
		const saved = await readJson<SaveRegionResponse>(regionId === null
			? await api.postForm(route('worlds.regions.store', { world: world.id }), form)
			: await api.patchForm(route('worlds.regions.update', { world: world.id, region: regionId }), form));
		reportLayoutWarnings(saved.layoutWarnings, addToast);
		if (saved.removedLinks?.length) addToast(`Links removed for passages no longer in the environment: ${saved.removedLinks.join(', ')}`, 'error');
		setEnvironment(null);
		setValue(toValue(saved));
		await onSaved(saved.id);
	});

	const remove = () => reportChange(addToast, { success: 'Region deleted', failure: 'Failed to delete region' }, async () => {
		if (regionId === null) return;
		setConfirmingDelete(false);
		await ensureOk(await api.delete(route('worlds.regions.destroy', { world: world.id, region: regionId })));
		await onDeleted();
	});

	if (!value) return <p className="text-fg-3 text-xs">Loading region...</p>;

	const savedRegion = regionId !== null && 'id' in value ? value : null;
	const regionNames = new Map(world.regions.map((region) => [region.id, region.name]));
	const spawn = world.spawnRegionId && world.spawnPassageId ? { regionId: world.spawnRegionId, passageId: world.spawnPassageId } : null;

	return (
		<div className="space-y-5">
			{regionId !== null && (
				<div className="flex justify-end">
					<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">DELETE REGION</button>
				</div>
			)}
			<RegionForm
				value={value}
				onChange={setValue}
				environmentFile={environment}
				onEnvironmentChange={setEnvironment}
				isSaving={isSaving}
				onSubmit={() => void save()}
				imagesEditor={savedRegion && <WorldImagesEditor routePrefix="worlds.regions.image" routeParams={{ world: world.id, region: savedRegion.id }} cardImageUrl={savedRegion.cardImageUrl} portraitImageUrl={savedRegion.portraitImageUrl} addToast={addToast} />}
				trackEditor={savedRegion && <WorldTrackEditor worldId={world.id} regionId={savedRegion.id} trackOriginalName={savedRegion.trackOriginalName} addToast={addToast} />}
			>
				{savedRegion && (
					<>
						<RegionPassagesEditor worldId={world.id} region={savedRegion} regions={world.regions} spawn={spawn} onLinksChange={onWorldReload} addToast={addToast} />
						<RegionObjectsEditor worldId={world.id} region={savedRegion} residents={world.residents.filter((resident) => resident.regionId === savedRegion.id)} inventoryConfig={inventoryConfig} onTermsChange={reloadTerms} addToast={addToast} />
						<WorldResidentsEditor worldId={world.id} region={savedRegion} residents={world.residents} regionNames={regionNames} inventoryConfig={inventoryConfig} onResidentsChange={onResidentsChange} addToast={addToast} />
					</>
				)}
			</RegionForm>
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete region"
					message={`Delete "${value.name}"? Its environment, its residents and the links to its passages will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={() => void remove()}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</div>
	);
}

export default function RegionsTab({ world, inventoryConfig, onWorldReload, onResidentsChange, addToast }: RegionsTabProps) {
	const [selectedId, setSelectedId] = useState(world.regions[0]?.id ?? null);

	const selectSaved = async (regionId: number) => {
		await onWorldReload();
		setSelectedId(regionId);
	};

	const afterDelete = async () => {
		const remaining = world.regions.filter((region) => region.id !== selectedId);
		setSelectedId(remaining[0]?.id ?? null);
		await onWorldReload();
	};

	return (
		<div className="grid grid-cols-1 md:grid-cols-[14rem_1fr] gap-5">
			<div className="space-y-1">
				<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase mb-2">Regions</p>
				{world.regions.map((region) => (
					<button
						key={region.id}
						type="button"
						onClick={() => setSelectedId(region.id)}
						className={`w-full text-left border px-3 py-2 text-sm transition-colors cursor-pointer ${selectedId === region.id ? 'border-accent text-accent bg-bg-1' : 'border-line-1 text-fg-1 hover:border-accent/50'}`}
					>
						{world.spawnRegionId === region.id && <span className="text-accent" title="Spawn point">★ </span>}
						{region.name}
						{hasWarning(region) && <span className="text-warning" title="Unlinked passages or no passages"> ⚠</span>}
					</button>
				))}
				<button type="button" onClick={() => setSelectedId(null)} className={`w-full text-left border border-dashed px-3 py-2 text-[0.7rem] tracking-[0.1em] transition-colors cursor-pointer ${selectedId === null ? 'border-accent text-accent' : 'border-line-1 text-fg-3 hover:text-fg-1'}`}>
					+ ADD REGION
				</button>
			</div>
			<RegionEditor key={selectedId ?? 'new'} world={world} inventoryConfig={inventoryConfig} regionId={selectedId} onSaved={selectSaved} onDeleted={afterDelete} onWorldReload={onWorldReload} onResidentsChange={onResidentsChange} addToast={addToast} />
		</div>
	);
}
