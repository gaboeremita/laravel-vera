import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Header from '../../components/Header.tsx';
import WorldForm from '../../components/world/WorldForm.tsx';
import RegionsTab from '../../components/world/regions/RegionsTab.tsx';
import WorldImagesEditor from '../../components/world/WorldImagesEditor.tsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.tsx';
import ItemsEditor from '../../components/world/inventory/ItemsEditor.tsx';
import StartingInventoryEditor from '../../components/world/inventory/StartingInventoryEditor.tsx';
import QuestsEditor from '../../components/world/quests/QuestsEditor.tsx';
import CampaignsEditor from '../../components/world/quests/CampaignsEditor.tsx';
import useFreshAnswer from '../../hooks/useFreshAnswer.ts';
import useSavedProviders from '../../hooks/useSavedProviders.ts';
import { useItemsQuery } from '../../store/world/items.ts';
import { startingInventoryOf, useStartingInventoriesQuery } from '../../store/world/startingInventories.ts';
import { useDeleteWorldMutation, useUpdateWorldMutation, useWorldQuery } from '../../store/world/worlds.ts';
import { toSentimentRows, toSentimentPayload } from '../../utils/sentiments.ts';
import type { WorldDraft } from '../../components/world/WorldForm.tsx';
import type { OpenWorld } from '../../store/world/worlds.ts';
import type { InventoryHolder } from '../../types/world.ts';

const TABS = [{ id: 'world', label: 'WORLD' }, { id: 'regions', label: 'REGIONS' }] as const;
const PLAYER: InventoryHolder = { type: 'player' };

function WorldEditor({ world }: { world: OpenWorld }) {
	const navigate = useNavigate();
	const aiProviders = useSavedProviders('ai-providers');
	const { data: items = [] } = useItemsQuery(world.id);
	const { data: starting } = useStartingInventoriesQuery(world.id);
	const [edits, setEdits] = useState<Partial<WorldDraft>>({});
	const [tab, setTab] = useState<typeof TABS[number]['id']>('world');
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [updateWorld, { isLoading: isSaving }] = useUpdateWorldMutation();
	const [deleteWorld] = useDeleteWorldMutation();
	const savedSentiments = useMemo(() => toSentimentRows(world.sentimentDefinitions), [world.sentimentDefinitions]);
	const draft = { ...world, sentimentDefinitions: savedSentiments, ...edits };

	const save = async () => {
		const { data: saved } = await updateWorld({
			worldId: world.id,
			payload: {
				name: draft.name, slug: draft.slug, description: draft.description,
				assistantContextPrompt: draft.assistantContextPrompt, npcContextPrompt: draft.npcContextPrompt,
				spawnRegionId: draft.spawnRegionId, spawnPassageId: draft.spawnPassageId, narratorModelId: draft.narratorModelId, reviewReveals: draft.reviewReveals,
				sentimentDefinitions: toSentimentPayload(draft.sentimentDefinitions),
				creatorPassword: draft.creatorPassword || null,
				clearCreatorPassword: draft.clearCreatorPassword ?? false,
			},
		});
		if (saved) setEdits({});
	};

	const confirmDelete = async () => {
		setConfirmingDelete(false);
		const { error } = await deleteWorld(world.id);
		if (!error) void navigate('/worlds');
	};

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
							value={draft}
							onChange={(changes) => setEdits((current) => ({ ...current, ...changes }))}
							regions={world.regions}
							aiProviders={aiProviders}
							itemsEditor={<ItemsEditor worldId={world.id} residents={world.residents} />}
							playerInventoryEditor={<StartingInventoryEditor worldId={world.id} holder={PLAYER} items={items} value={startingInventoryOf(starting, PLAYER)} />}
							imagesEditor={<WorldImagesEditor worldId={world.id} cardImageUrl={world.cardImageUrl} portraitImageUrl={world.portraitImageUrl} />}
							isSaving={isSaving}
							onSubmit={() => void save()}
						/>
						<QuestsEditor worldId={world.id} />
						<CampaignsEditor worldId={world.id} />
					</>
				) : (
					<RegionsTab world={world} />
				)}
			</div>
			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete world"
					message={`Delete "${draft.name}"? Its regions, environment assets, resident placements and sessions will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={() => void confirmDelete()}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</>
	);
}

/** Loads the world to edit. When that fails, the user goes back to the list. */
function WorldLoader({ worldId }: { worldId: number }) {
	const { data: world, ...query } = useWorldQuery(worldId);
	const { isLoading, hasFailed } = useFreshAnswer(query);

	if (hasFailed) return <Navigate to="/worlds" replace />;
	if (isLoading || !world) return null;

	return <WorldEditor world={world} />;
}

export default function EditWorldPage() {
	const worldId = Number(useParams().worldId);

	return <WorldLoader key={worldId} worldId={worldId} />;
}
