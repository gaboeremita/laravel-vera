import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { floorAt } from '../../components/world/navigation/worldLocation.js';
import { selectOnlookers } from '../../components/world/residents/onlookers.js';

const USER_SIGHT_HEIGHT = 1.2;

/**
 * Tells the residents who can see the user what the user just did: the one
 * they chat with hears it as a line of the chat, the others remember it.
 * Returns the function that does it, given `line` and `observation`, which
 * each take the name of whoever the user is on top of as the reader knows
 * them, and that resident's id.
 */
export default function useOnlookers({ world, worldId, sessionId, live, chat, residentNames, addToast }) {
	const { playerState, residentPositions, residentCommands, collisionWorld } = live;

	const findOnlookers = (foot) => {
		const floorOf = (y) => floorAt(world.layout, y)?.id ?? null;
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
			hasLineOfSight: (from, to) => collisionWorld.current.hasLineOfSight(from, to),
		});
	};

	const remember = async (resident, line) => {
		const { name } = resident.assistant;
		try {
			await readJson(await api.post(route('worlds.sessions.residents.observations.store', { world: worldId, session: sessionId, resident: resident.id }), { line }));
		} catch (error) {
			console.error(`[useOnlookers] could not tell ${name} what the user did`, error);
			addToast(`Could not tell ${name} what you did (${error.message})`, 'error');
		}
	};

	return ({ line, observation }, partnerId) => {
		const foot = playerState.current?.footPosition;
		if (!foot || !sessionId) return;
		const partnerFor = (resident, selfWord) => {
			if (partnerId === null) return null;
			return partnerId === resident.id ? selfWord : residentNames.get(partnerId);
		};
		for (const resident of findOnlookers(foot)) {
			if (resident.id === chat.resident?.id) chat.actionSender.current?.(line(partnerFor(resident, 'you')));
			else void remember(resident, observation(partnerFor(resident, 'me')));
		}
	};
}
