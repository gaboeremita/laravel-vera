import { useState } from 'react';
import { reportLayoutWarnings } from '../../../utils/world/layoutWarnings.ts';
import RegionForm from './RegionForm.tsx';
import RegionPassagesEditor from './RegionPassagesEditor.tsx';
import WorldImagesEditor from '../WorldImagesEditor.tsx';
import WorldTrackEditor from '../WorldTrackEditor.tsx';
import WorldResidentsEditor from '../residents/WorldResidentsEditor.tsx';
import RegionObjectsEditor from './RegionObjectsEditor.tsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.tsx';
import useFreshAnswer from '../../../hooks/useFreshAnswer.ts';
import { useAppDispatch } from '../../../store/hooks.ts';
import { toastShown } from '../../../store/toasts.ts';
import { useDeleteRegionMutation, useRegionQuery, useSaveRegionMutation } from '../../../store/world/regions.ts';
import type { RegionFields } from '../../../store/world/regions.ts';
import type { OpenWorld } from '../../../store/world/worlds.ts';
import type { Region, RegionSummary } from '../../../types/world.ts';

interface RegionEditorProps {
	world: OpenWorld;
	/** Null for a region that isn't saved yet. */
	region: Region | null;
	onCreated: (regionId: number) => void;
	onDeleted: () => void;
}

interface RegionLoaderProps extends Omit<RegionEditorProps, 'region'> {
	regionId: number;
}

const NEW_REGION: RegionFields = { name: '', slug: '', description: '', assistantContextPrompt: '', npcContextPrompt: '', settings: { theme: 'default' } };

function hasWarning(region: RegionSummary) {
	return region.warnings.noPassages || region.warnings.unlinkedPassages > 0;
}

function RegionEditor({ world, region, onCreated, onDeleted }: RegionEditorProps) {
	const dispatch = useAppDispatch();
	const [edits, setEdits] = useState<Partial<RegionFields>>({});
	const [environment, setEnvironment] = useState<File | null>(null);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [saveRegion, { isLoading: isSaving }] = useSaveRegionMutation();
	const [deleteRegion] = useDeleteRegionMutation();
	const saved = region ?? NEW_REGION;
	const draft: RegionFields = { ...saved, settings: saved.settings ?? NEW_REGION.settings, ...edits };

	const save = async () => {
		const { data } = await saveRegion({ worldId: world.id, regionId: region?.id ?? null, fields: draft, environment });
		if (!data) return;
		dispatch(reportLayoutWarnings(data.layoutWarnings));
		if (data.removedLinks?.length) dispatch(toastShown(`Links removed for passages no longer in the environment: ${data.removedLinks.join(', ')}`, 'error'));
		setEnvironment(null);
		setEdits({});
		if (!region) onCreated(data.id);
	};

	const remove = async (regionId: number) => {
		setConfirmingDelete(false);
		const { error } = await deleteRegion({ worldId: world.id, regionId });
		if (!error) onDeleted();
	};

	const regionNames = new Map(world.regions.map(({ id, name }) => [id, name]));
	const spawn = world.spawnRegionId && world.spawnPassageId ? { regionId: world.spawnRegionId, passageId: world.spawnPassageId } : null;

	return (
		<div className="space-y-5">
			{region && (
				<div className="flex justify-end">
					<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">DELETE REGION</button>
				</div>
			)}
			<RegionForm
				value={draft}
				onChange={(changes) => setEdits((current) => ({ ...current, ...changes }))}
				environmentUrl={region?.environmentUrl ?? null}
				environmentFile={environment}
				onEnvironmentChange={setEnvironment}
				isSaving={isSaving}
				onSubmit={() => void save()}
				imagesEditor={region && <WorldImagesEditor worldId={world.id} regionId={region.id} cardImageUrl={region.cardImageUrl} portraitImageUrl={region.portraitImageUrl} />}
				trackEditor={region && <WorldTrackEditor worldId={world.id} regionId={region.id} trackOriginalName={region.trackOriginalName} />}
			>
				{region && (
					<>
						<RegionPassagesEditor worldId={world.id} region={region} regions={world.regions} spawn={spawn} />
						<RegionObjectsEditor worldId={world.id} region={region} residents={world.residents.filter((resident) => resident.regionId === region.id)} />
						<WorldResidentsEditor worldId={world.id} region={region} residents={world.residents} regionNames={regionNames} />
					</>
				)}
			</RegionForm>
			{confirmingDelete && region && (
				<DeleteConfirmation
					title="Delete region"
					message={`Delete "${draft.name}"? Its environment, its residents and the links to its passages will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={() => void remove(region.id)}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</div>
	);
}

function RegionLoader({ regionId, ...editor }: RegionLoaderProps) {
	const { data: region, ...query } = useRegionQuery({ worldId: editor.world.id, regionId });
	const { isLoading, hasFailed } = useFreshAnswer(query);

	if (hasFailed) return <p className="text-danger text-sm">The region couldn't be loaded. Reload the page to try again.</p>;
	if (isLoading || !region) return <p className="text-fg-3 text-xs">Loading region...</p>;

	return <RegionEditor region={region} {...editor} />;
}

export default function RegionsTab({ world }: { world: OpenWorld }) {
	const [selectedId, setSelectedId] = useState(world.regions[0]?.id ?? null);

	const selectRemaining = () => setSelectedId(world.regions.find((region) => region.id !== selectedId)?.id ?? null);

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
			{selectedId === null
				? <RegionEditor world={world} region={null} onCreated={setSelectedId} onDeleted={selectRemaining} />
				: <RegionLoader key={selectedId} world={world} regionId={selectedId} onCreated={setSelectedId} onDeleted={selectRemaining} />}
		</div>
	);
}
