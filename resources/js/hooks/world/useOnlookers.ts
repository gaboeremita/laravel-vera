import type { CurrentWorld, Point, Resident } from '../../types/world.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentChat } from './useResidentChat.ts';
import { floorAt } from '../../components/world/navigation/worldLocation.ts';
import { selectOnlookers } from '../../components/world/residents/onlookers.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { residentConversationsApi } from '../../store/world/residentConversations.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

const USER_SIGHT_HEIGHT = 1.2;

/** How something the user did reads to the resident they talk to, and to one who only sees it. */
export interface ActivityLines {
	line: (partner?: string | null) => string;
	observation: (partner?: string | null) => string;
}

interface OnlookersOptions {
	world: CurrentWorld | null;
	sessionIds: SessionIds | null;
	live: LiveWorld;
	chat: ResidentChat;
	residentNames: Map<number, string>;
}

/**
 * Tells the residents who can see the user what the user just did: the one
 * they chat with hears it as a line of the chat, the others remember it.
 * Returns the function that does it, given `line` and `observation`, which
 * each take the name of whoever the user is on top of as the reader knows
 * them, and that resident's id.
 */
export default function useOnlookers({ world, sessionIds, live, chat, residentNames }: OnlookersOptions): (lines: ActivityLines, partnerId: number | null) => void {
	const dispatch = useAppDispatch();
	const { playerState, residentPositions, residentCommands, collisionWorld } = live;

	const findOnlookers = (foot: Point) => {
		if (!world) return [];
		const floorOf = (y: number) => floorAt(world.layout, y)?.id ?? null;
		return selectOnlookers({
			residents: world.residents,
			userEye: { x: foot.x, y: foot.y + USER_SIGHT_HEIGHT, z: foot.z },
			userFloorId: floorOf(foot.y),
			floorOf,
			residentPose: (residentId) => {
				const position = residentPositions.current.get(residentId);
				const yaw = residentCommands.current.get(residentId)?.state().rotation.y;
				return position && yaw !== undefined ? { position, yaw } : null;
			},
			hasLineOfSight: (from, to) => collisionWorld.current?.hasLineOfSight(from, to) ?? false,
		});
	};

	const remember = (ids: SessionIds, resident: Resident, line: string) => {
		void dispatch(residentConversationsApi.endpoints.addObservation.initiate({ ...ids, residentId: resident.id, line, what: `Could not tell ${resident.assistant.name} what you did` }, { track: false }));
	};

	return ({ line, observation }, partnerId) => {
		const foot = playerState.current?.footPosition;
		if (!foot || !sessionIds) return;
		const partnerFor = (resident: Resident, selfWord: string) => {
			if (partnerId === null) return null;
			return partnerId === resident.id ? selfWord : residentNames.get(partnerId);
		};
		for (const resident of findOnlookers(foot)) {
			if (resident.id === chat.resident?.id) chat.actionSender.current?.(line(partnerFor(resident, 'you')));
			else remember(sessionIds, resident, observation(partnerFor(resident, 'me')));
		}
	};
}
