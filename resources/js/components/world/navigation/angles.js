/** The shortest turn from one angle to another, from -π to π. */
export function angleBetween(from, to) {
	return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The angle part of the way along the shortest turn, `progress` going from 0 to 1. */
export function lerpAngle(from, to, progress) {
	return from + angleBetween(from, to) * progress;
}
