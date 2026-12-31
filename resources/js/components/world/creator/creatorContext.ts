import type { RefObject } from 'react';
import type { CreatorMenuState, CreatorOverview } from '../../../hooks/world/useCreatorMenu.ts';
import type { CreatorResidents } from '../../../hooks/world/useCreatorResidents.ts';
import type { TravelDestination } from '../../../hooks/world/useWorldTravel.ts';
import type { Inventory, InventoryHolder, KnownFact, Point, Resident, SessionObjectState } from '../../../types/world.ts';

/** What the Creator menu reads and changes of the world the player is in. */
export interface CreatorContext extends Pick<CreatorResidents, 'summon' | 'send' | 'sendHome' | 'freeze'> {
	regionId: number;
	residents: Resident[];
	thoughts: Record<number, string | null>;
	getPlayerPosition: () => Point | null;
	flying: boolean;
	setFlying: (on: boolean) => void;
	fastWalk: boolean;
	setFastWalk: (on: boolean) => void;
	showZones: boolean;
	setShowZones: (on: boolean) => void;
	goTo: (destination: TravelDestination) => Promise<boolean>;
	applyInventory: (inventory: Inventory | null | undefined) => void;
	applyLearnedFacts: (learnedFacts: KnownFact[] | null | undefined) => void;
	forgetFact: (factId: number) => void;
	applyObjectState: (objectState: SessionObjectState) => void;
}

/** What every tab of the Creator menu is given. The open tab puts in `arrowHandlerRef` what the up and down keys do. */
export interface CreatorTabProps {
	overview: CreatorOverview;
	creator: CreatorMenuState;
	context: CreatorContext;
	arrowHandlerRef: RefObject<((step: number) => void) | null>;
	itemsHolder: InventoryHolder | null;
	openItems: (holder: InventoryHolder) => void;
}
