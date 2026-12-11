export const POSTURES = [
	{ key: 'standing', label: 'Standing' },
	{ key: 'sitting', label: 'Sitting' },
	{ key: 'lying', label: 'Lying' },
	{ key: 'reclining', label: 'Reclining' },
	{ key: 'swimming', label: 'Swimming' },
];

export const WORLD_MOTION_POSES = [
	{ key: 'walkStart', name: 'walk-start', posture: 'standing', label: 'Walk Start', description: 'Plays once before the resident begins moving.' },
	{ key: 'walk', name: 'walk', posture: 'standing', label: 'Walk', description: 'Loops while the resident walks forward.' },
	{ key: 'walkStop', name: 'walk-stop', posture: 'standing', label: 'Walk Stop', description: 'Plays once when the resident comes to a stop.' },
	{ key: 'greeting', name: 'greeting', posture: 'standing', label: 'Greeting', description: 'Plays once when the player starts a conversation.' },
	{ key: 'talk', name: 'talk', posture: 'standing', label: 'Talk', description: 'Loops while the resident speaks standing, and holds for as long as they talk.' },
	{ key: 'talkSitting', name: 'talk', posture: 'sitting', label: 'Talk', description: 'Loops while the resident speaks seated, and holds for as long as they talk.' },
	{ key: 'swim', name: 'swim', posture: 'swimming', label: 'Swim', description: 'Loops while the resident swims through deep water.' },
	{ key: 'swimToEdge', name: 'swim-to-edge', posture: 'swimming', label: 'Swim To Edge', description: 'Plays once when the resident stops at the side of the pool, and holds while they rest there.' },
];

const MOTION_POSE_NAMES = {
	walkStart: ['walk-start', 'walk_start', 'walk start'],
	walk: ['walk', 'walking', 'walk-cycle', 'walk_cycle', 'walk cycle'],
	walkStop: ['walk-stop', 'walk_stop', 'walk stop'],
	greeting: ['greeting', 'greet'],
	talk: ['talk', 'talking'],
	talkSitting: ['talk', 'talking'],
	swim: ['swim', 'swimming'],
	swimToEdge: ['swim-to-edge', 'swim_to_edge', 'swim to edge', 'swimming-to-edge', 'swimming_to_edge', 'swimming to edge'],
};

const postureOf = (pose) => pose?.posture ?? 'standing';
const sameName = (a, b) => a?.trim().toLowerCase() === b?.trim().toLowerCase();

export function findWorldMotionPose(poses = [], key) {
	const names = MOTION_POSE_NAMES[key] ?? [];
	const posture = WORLD_MOTION_POSES.find((definition) => definition.key === key)?.posture ?? 'standing';
	return poses.find((pose) => postureOf(pose) === posture && names.includes(pose.name?.trim().toLowerCase())) ?? null;
}

export function isWorldMotionPose(pose) {
	return WORLD_MOTION_POSES.some(({ key }) => findWorldMotionPose([pose], key));
}

/**
 * The version of a pose to play in a posture; a pose never changes the
 * resident's posture, so with no version for it they stay as they are.
 *
 * @returns {object | null}
 */
export function resolvePose(poses = [], name, posture = 'standing') {
	return poses.find((pose) => postureOf(pose) === posture && sameName(pose.name, name)) ?? null;
}

/**
 * The pose a resident holds while resting in a posture; a posture without its own
 * default falls back to the standing default.
 */
export function defaultPoseFor(poses = [], posture = 'standing') {
	return poses.find((pose) => postureOf(pose) === posture && sameName(pose.name, 'default'))
		?? poses.find((pose) => postureOf(pose) === 'standing' && sameName(pose.name, 'default'))
		?? null;
}

/**
 * The clips a resident's body keeps ready, by what they are for: standing
 * still and each resting posture under the posture's name, and the world
 * motion poses under their key. Standing clips are moved by the world, so
 * they play in place; a resting posture keeps its clip's own height, which is
 * what lowers the body onto a seat or a bed.
 */
export function residentClips(poses) {
	const motion = (key, traits) => ({ name: key, url: findWorldMotionPose(poses, key)?.animationUrl, loops: false, staysInPlace: true, isStanding: true, ...traits });
	const resting = (posture) => {
		const pose = defaultPoseFor(poses, posture);
		return { name: posture, url: pose?.posture === posture ? pose.animationUrl : null, loops: true, staysInPlace: false, isStanding: false };
	};
	return [
		{ name: 'standing', url: defaultPoseFor(poses, 'standing')?.animationUrl, loops: true, staysInPlace: true, isStanding: true },
		motion('walkStart'),
		motion('walk', { loops: true }),
		motion('walkStop'),
		motion('talk', { loops: true }),
		motion('talkSitting', { loops: true, staysInPlace: false, isStanding: false }),
		motion('swim', { loops: true, isStanding: false }),
		motion('swimToEdge', { isStanding: false, holdsEnd: true }),
		...POSTURES.filter(({ key }) => key !== 'standing').map(({ key }) => resting(key)),
	].filter(({ url }) => url);
}
