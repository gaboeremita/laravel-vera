import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../../utils/api.js';
import { reportChange } from '../../utils/reportChange.js';
import Header from '../../components/Header.jsx';
import WorldForm from '../../components/world/WorldForm.jsx';
import RegionsTab from '../../components/world/regions/RegionsTab.jsx';
import WorldImagesEditor from '../../components/world/WorldImagesEditor.jsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.jsx';
import ItemsEditor from '../../components/world/inventory/ItemsEditor.jsx';
import StartingInventoryEditor from '../../components/world/inventory/StartingInventoryEditor.jsx';
import useWorldInventoryConfig from '../../hooks/world/useWorldInventoryConfig.js';
import QuestsEditor from '../../components/world/quests/QuestsEditor.jsx';
import CampaignsEditor from '../../components/world/quests/CampaignsEditor.jsx';
import { toSentimentRows, toSentimentPayload } from '../../utils/sentiments.js';
import useQuestOptions from '../../hooks/world/useQuestOptions.js';
import { useAiProviders } from '../../hooks/useProviders.js';
import useServerData from '../../hooks/useServerData.js';

const TABS = [{ id: 'world', label: 'WORLD' }, { id: 'regions', label: 'REGIONS' }];

function toValue(world) {
	return { ...world, spawnRegionId: world.spawnRegionId ?? null, spawnPassageId: world.spawnPassageId ?? null, regions: world.regions ?? [], residents: world.residents ?? [], sentimentDefinitions: toSentimentRows(world.sentimentDefinitions) };
}

function QuestsAndCampaigns({ worldId, worldVersion, addToast }) {
	const loadQuests = useCallback(async () => readJson(await api.get(route('worlds.quests.index', { world: worldId }))), [worldId]);
	const loadCampaigns = useCallback(async () => readJson(await api.get(route('worlds.campaigns.index', { world: worldId }))), [worldId]);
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
	const { worldId } = useParams();
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const aiProviders = useAiProviders(addToast);
	const [value, setValue] = useState(null);
	const [tab, setTab] = useState('world');
	const [isSaving, setIsSaving] = useState(false);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const inventoryConfig = useWorldInventoryConfig(worldId, addToast);
	const [worldVersion, setWorldVersion] = useState(0);

	const fetchWorld = useCallback(async () => toValue(await readJson(await api.get(route('worlds.show', { world: worldId })))), [worldId]);
	const giveUp = useEffectEvent((error) => {
		addToast(error.message || 'Failed to load the world', 'error');
		navigate('/worlds');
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
	const setResidents = (update) => setValue((current) => ({ ...current, residents: update(current.residents) }));

	const save = () => reportChange(addToast, { success: 'World saved', failure: 'Failed to save world', setIsBusy: setIsSaving }, async () => {
		const saved = await readJson(await api.patch(route('worlds.update', { world: worldId }), {
			name: value.name, slug: value.slug, description: value.description,
			assistantContextPrompt: value.assistantContextPrompt, npcContextPrompt: value.npcContextPrompt,
			spawnRegionId: value.spawnRegionId, spawnPassageId: value.spawnPassageId, narratorModelId: value.narratorModelId ?? null, reviewReveals: value.reviewReveals ?? true,
			sentimentDefinitions: toSentimentPayload(value.sentimentDefinitions),
			creatorPassword: value.creatorPassword || null,
			clearCreatorPassword: value.clearCreatorPassword ?? false,
		}));
		setValue(toValue(saved));
		setWorldVersion((version) => version + 1);
	});

	const confirmDelete = () => reportChange(addToast, { success: 'World deleted', failure: 'Failed to delete world' }, async () => {
		setConfirmingDelete(false);
		await ensureOk(await api.delete(route('worlds.destroy', { world: worldId })));
		navigate('/worlds');
	});

	if (!value) return null;

	return (
		<>
			<Header hideSettings onBack={() => navigate('/worlds')} actions={<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">DELETE</button>}>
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
							onSubmit={save}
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
					onConfirm={confirmDelete}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</>
	);
}
