import type { RefObject } from 'react';
import type { CreatorMenuState } from '../../../hooks/world/useCreatorMenu.ts';
import type { CreatorResidents } from '../../../hooks/world/useCreatorResidents.ts';
import type { CreatorOverview, TravelDestination } from '../../../store/world/creator.ts';
import type { SessionIds } from '../../../store/world/sessions.ts';
import type { InventoryHolder, Point, Resident } from '../../../types/world.ts';

/** What the Creator menu reads and changes of the world the player is in. */
export interface CreatorContext extends Pick<CreatorResidents, 'summon' | 'send' | 'sendHome' | 'freeze'> {
	sessionIds: SessionIds;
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
