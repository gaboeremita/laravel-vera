import { useState } from 'react';
import Accordion from '../../common/Accordion.tsx';
import ActivityTermsEditor from '../activities/ActivityTermsEditor.tsx';
import StartingInventoryEditor from '../inventory/StartingInventoryEditor.tsx';
import { blockingObjectIds } from '../../../utils/world/activityResponses.ts';
import { useWorldFactsQuery } from '../../../store/world/facts.ts';
import { useItemsQuery } from '../../../store/world/items.ts';
import { NO_QUEST_OPTIONS, useQuestOptionsQuery } from '../../../store/world/quests.ts';
import { startingInventoryOf, useStartingInventoriesQuery } from '../../../store/world/startingInventories.ts';
import type { QuestOptions } from '../../../store/world/quests.ts';
import type { Activity, FactChoice, InventoryHolder, Item, Region, Resident, StartingInventory, WorldObject } from '../../../types/world.ts';

interface RegionObjectsEditorProps {
	worldId: number;
	region: Region;
	residents: Resident[];
}

interface ObjectRowProps extends RegionObjectsEditorProps {
	object: WorldObject;
	holder: InventoryHolder;
	stock: StartingInventory | undefined;
	items: Item[];
	facts: FactChoice[];
	conditionOptions: QuestOptions;
}

function uniqueActivities(object: WorldObject) {
	const seen = new Map<string, Activity>();
	for (const spot of object.spots ?? []) {
		for (const activity of spot.activities ?? []) if (!seen.has(activity.id)) seen.set(activity.id, activity);
	}
	return [...seen.values()];
}

function ObjectRow({ worldId, region, object, holder, stock, residents, items, facts, conditionOptions }: ObjectRowProps) {
	const [collapsed, setCollapsed] = useState(true);
	const activities = uniqueActivities(object);
	const termsFor = (activityId: string) => (region.activityTerms ?? []).find((terms) => terms.objectId === object.id && terms.activityId === activityId) ?? null;
	const stockedCount = stock?.items?.length ?? 0;
	const termsCount = activities.filter((activity) => termsFor(activity.id)).length;
	const blocks = blockingObjectIds(region.activityTerms).has(object.id);

	return (
		<Accordion
			title={object.name}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={
				<span className="flex gap-1">
					{stockedCount > 0 && <span className="border border-line-1 px-1.5 py-0.5 text-[0.6rem] tracking-[0.1em] text-fg-3">{stockedCount} ITEM{stockedCount === 1 ? '' : 'S'}</span>}
					{blocks && <span className="border border-accent/40 px-1.5 py-0.5 text-[0.6rem] tracking-[0.1em] text-accent">BLOCKS</span>}
					{termsCount > 0 && <span className="border border-accent/40 px-1.5 py-0.5 text-[0.6rem] tracking-[0.1em] text-accent">{termsCount} WITH TERMS</span>}
				</span>
			}
		>
			{object.description && <p className="text-fg-3 text-xs">{object.description}</p>}
			{blocks && <p className="text-fg-3 text-xs">A response makes it passable, so its meshes block the player until that response runs. Residents walk through.</p>}
			<div>
				<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] mb-3">STOCK <span className="normal-case tracking-normal">— what it holds at the start of every session; mark items the player can take</span></p>
				<StartingInventoryEditor worldId={worldId} holder={holder} items={items} value={stock} />
			</div>
			<div className="border-t border-line-1 pt-4 space-y-2">
				<p className="text-fg-3 text-[0.65rem] tracking-[0.15em]">ACTIVITIES <span className="normal-case tracking-normal">— what happens when the player uses each one</span></p>
				{activities.length === 0 ? (
					<p className="text-fg-3 text-xs">This object offers no activities.</p>
				) : activities.map((activity) => (
					<ActivityTermsEditor key={activity.id} worldId={worldId} regionId={region.id} objectId={object.id} activity={activity} terms={termsFor(activity.id)} items={items} facts={facts} residents={residents} options={conditionOptions} />
				))}
			</div>
		</Accordion>
	);
}

/** Every object of the region's environment: its stock and what its activities do. */
export default function RegionObjectsEditor({ worldId, region, residents }: RegionObjectsEditorProps) {
	const [collapsed, setCollapsed] = useState(true);
	const objects = region.layout?.objects ?? [];
	const { data: items = [] } = useItemsQuery(worldId);
	const { data: facts = [] } = useWorldFactsQuery(worldId);
	const { data: starting } = useStartingInventoriesQuery(worldId);
	const { data: conditionOptions = NO_QUEST_OPTIONS } = useQuestOptionsQuery(worldId);

	return (
		<Accordion label="OBJECTS" collapsed={collapsed} onToggle={() => setCollapsed((current) => !current)} actions={<span className="text-fg-3 text-xs">{objects.length}</span>}>
			{objects.length === 0 ? (
				<p className="text-fg-3 text-xs">This region's environment has no object markers.</p>
			) : (
				<div className="space-y-2">
					{objects.map((object) => {
						const holder: InventoryHolder = { type: 'object', regionId: region.id, objectId: object.id };
						return <ObjectRow key={object.id} worldId={worldId} region={region} object={object} holder={holder} stock={startingInventoryOf(starting, holder)} residents={residents} items={items} facts={facts} conditionOptions={conditionOptions} />;
					})}
				</div>
			)}
		</Accordion>
	);
}
