import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../../utils/api.ts';
import { failureReason, reportChange } from '../../utils/reportChange.ts';
import Header from '../../components/Header.tsx';
import WorldForm from '../../components/world/WorldForm.tsx';
import RegionsTab from '../../components/world/regions/RegionsTab.tsx';
import WorldImagesEditor from '../../components/world/WorldImagesEditor.tsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.tsx';
import ItemsEditor from '../../components/world/inventory/ItemsEditor.tsx';
import StartingInventoryEditor from '../../components/world/inventory/StartingInventoryEditor.tsx';
import useWorldInventoryConfig from '../../hooks/world/useWorldInventoryConfig.ts';
import QuestsEditor from '../../components/world/quests/QuestsEditor.tsx';
import CampaignsEditor from '../../components/world/quests/CampaignsEditor.tsx';
import { toSentimentRows, toSentimentPayload } from '../../utils/sentiments.ts';
import useQuestOptions from '../../hooks/world/useQuestOptions.ts';
import { useAiProviders } from '../../hooks/useProviders.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { WorldDraft } from '../../components/world/WorldForm.tsx';
import type { AddToast } from '../../hooks/useToast.ts';
import type { LayoutContext } from '../../layouts/AuthenticatedLayout.tsx';
import type { Campaign, Quest } from '../../types/quests.ts';
import type { RegionSummary, Resident, World } from '../../types/world.ts';
import type { SentimentRow } from '../../utils/sentiments.ts';

const TABS = [{ id: 'world', label: 'WORLD' }, { id: 'regions', label: 'REGIONS' }] as const;

/** A world as its page edits it. */
interface EditedWorld extends Omit<World, 'sentimentDefinitions'>, Pick<WorldDraft, 'creatorPassword' | 'clearCreatorPassword'> {
	regions: RegionSummary[];
	residents: Resident[];
	sentimentDefinitions: SentimentRow[];
}

interface QuestsAndCampaignsProps {
	worldId: number;
	worldVersion: number;
	addToast: AddToast;
}

function toValue(world: World): EditedWorld {
	return { ...world, regions: world.regions ?? [], residents: world.residents ?? [], sentimentDefinitions: toSentimentRows(world.sentimentDefinitions) };
}

function QuestsAndCampaigns({ worldId, worldVersion, addToast }: QuestsAndCampaignsProps) {
	const loadQuests = useCallback(async () => readJson<Quest[]>(await api.get(route('worlds.quests.index', { world: worldId }))), [worldId]);
	const loadCampaigns = useCallback(async () => readJson<Campaign[]>(await api.get(route('worlds.campaigns.index', { world: worldId }))), [worldId]);
	const { data: quests, reload: reloadQuests } = useServerData(loadQuests, { initial: [], failure: 'Failed to load quests', addToast, version: worldVersion });
	const { data: campaigns, reload: reloadCampaigns } = useServerData(loadCampaigns, { initial: [], failure: 'Failed to load campaigns', addToast });
	const { options, reload: reloadOptions } = useQuestOptions(worldId, addToast, worldVersion);
	const refresh = () => Promise.all([reloadQuests(), reloadCampaigns(), reloadOptions()]);

	return (
		<>
			<QuestsEditor worldId={worldId} quests={quests} campaigns={campaigns} options={options} onChanged={refresh} addToast={addToast} />
			<CampaignsEditor worldId={worldId} quests={quests} campaigns={campaigns} onChanged={refresh} addToast={addToast} />
		</>
	);
}

export default function EditWorldPage() {
	const { worldId } = useParams() as { worldId: string };
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const aiProviders = useAiProviders(addToast);
	const [value, setValue] = useState<EditedWorld | null>(null);
	const [tab, setTab] = useState<typeof TABS[number]['id']>('world');
	const [isSaving, setIsSaving] = useState(false);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const inventoryConfig = useWorldInventoryConfig(worldId, addToast);
	const [worldVersion, setWorldVersion] = useState(0);

	const fetchWorld = useCallback(async () => toValue(await readJson<World>(await api.get(route('worlds.show', { world: worldId })))), [worldId]);
	const giveUp = useEffectEvent((error: unknown) => {
		addToast(failureReason(error, 'Failed to load the world'), 'error');
		void navigate('/worlds');
	});

	useEffect(() => {
		let isCurrent = true;
		const load = async () => {
			try {
				const world = await fetchWorld();
				if (isCurrent) setValue(world);
			} catch (error) {
				if (isCurrent) giveUp(error);
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [fetchWorld]);

	const reloadWorld = () => reportChange(addToast, { failure: 'Failed to load the world' }, async () => setValue(await fetchWorld()));
	const setResidents = (update: (residents: Resident[]) => Resident[]) => setValue((current) => current && { ...current, residents: update(current.residents) });

	const save = (edited: EditedWorld) => reportChange(addToast, { success: 'World saved', failure: 'Failed to save world', setIsBusy: setIsSaving }, async () => {
		const saved = await readJson<World>(await api.patch(route('worlds.update', { world: worldId }), {
			name: edited.name, slug: edited.slug, description: edited.description,
			assistantContextPrompt: edited.assistantContextPrompt, npcContextPrompt: edited.npcContextPrompt,
			spawnRegionId: edited.spawnRegionId, spawnPassageId: edited.spawnPassageId, narratorModelId: edited.narratorModelId, reviewReveals: edited.reviewReveals,
			sentimentDefinitions: toSentimentPayload(edited.sentimentDefinitions),
			creatorPassword: edited.creatorPassword || null,
			clearCreatorPassword: edited.clearCreatorPassword ?? false,
		}));
		setValue(toValue(saved));
		setWorldVersion((version) => version + 1);
	});

	const confirmDelete = () => reportChange(addToast, { success: 'World deleted', failure: 'Failed to delete world' }, async () => {
		setConfirmingDelete(false);
		await ensureOk(await api.delete(route('worlds.destroy', { world: worldId })));
		void navigate('/worlds');
	});

	if (!value) return null;

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/worlds')} actions={<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">DELETE</button>}>
				<span className="text-fg-2 text-lg tracking-[0.05em]">Edit World</span>
			</Header>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-5">
				<div className="flex gap-2 border-b border-line-1">
					{TABS.map((item) => (
						<button key={item.id} type="button" onClick={() => setTab(item.id)} className={`px-4 py-2 text-[0.7rem] tracking-[0.1em] cursor-pointer transition-colors border-b-2 -mb-px ${tab === item.id ? 'border-accent text-accent' : 'border-transparent text-fg-3 hover:text-fg-1'}`}>
							{item.label}
						</button>
					))}
				</div>
				{tab === 'world' ? (
					<>
						<WorldForm
							value={value}
							onChange={setValue}
							regions={value.regions}
							aiProviders={aiProviders}
							itemsEditor={<ItemsEditor worldId={value.id} items={inventoryConfig.items} facts={inventoryConfig.facts} archiveEntries={inventoryConfig.archiveEntries} residents={value.residents} onItemsChange={inventoryConfig.reloadItems} addToast={addToast} />}
							playerInventoryEditor={
								<StartingInventoryEditor
									items={inventoryConfig.items}
									value={inventoryConfig.starting.player}
									allowUnlimited={false}
									saveLabel="SAVE STARTING INVENTORY"
									onSave={(draft) => inventoryConfig.saveStarting('worlds.starting-inventories.player.update', {}, draft, (current, saved) => ({ ...current, player: saved }))}
								/>
							}
							imagesEditor={<WorldImagesEditor routePrefix="worlds.image" routeParams={{ world: value.id }} cardImageUrl={value.cardImageUrl} portraitImageUrl={value.portraitImageUrl} addToast={addToast} />}
							isSaving={isSaving}
							onSubmit={() => void save(value)}
						/>
						<QuestsAndCampaigns key={value.id} worldId={value.id} worldVersion={worldVersion} addToast={addToast} />
					</>
				) : (
					<RegionsTab world={value} inventoryConfig={inventoryConfig} onWorldReload={reloadWorld} onResidentsChange={setResidents} addToast={addToast} />
				)}
			</div>
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete world"
					message={`Delete "${value.name}"? Its regions, environment assets, resident placements and sessions will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={() => void confirmDelete()}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</>
	);
}
