import { Vector3 } from 'three';

const CHECK_SECONDS = 0.25;
const STUCK_SECONDS = 0.5;

/** Watches one body for being inside a wall, and finds it a free place once it has been there for a moment. */
export function createStuckCheck() {
	let checkAt = 0;
	let stuckSince = null;
	let lastClear = null;

	return {
		/** The place to move the body to, or null while it can stay where it is. */
		freePlace({ position, now, collisionWorld, navigation = null }) {
			if (now < checkAt) return null;
			checkAt = now + CHECK_SECONDS;
			if (!collisionWorld.isBodyBlocked(position)) {
				stuckSince = null;
				lastClear = (lastClear ?? new Vector3()).copy(position);
				return null;
			}
			stuckSince ??= now;
			if (now - stuckSince < STUCK_SECONDS) return null;
			stuckSince = null;
			return collisionWorld.freeBodyPosition(position, navigation, lastClear);
		},
		/** For a body that may overlap things for now, such as one sitting down. */
		pause() {
			stuckSince = null;
		},
		/** For a body moved somewhere else, whose last clear place no longer counts. */
		reset() {
			checkAt = 0;
			stuckSince = null;
			lastClear = null;
		},
	};
}
