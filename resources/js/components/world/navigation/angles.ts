/** The shortest turn from one angle to another, from -π to π. */
export function angleBetween(from: number, to: number): number {
	return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The angle part of the way along the shortest turn, `progress` going from 0 to 1. */
export function lerpAngle(from: number, to: number, progress: number): number {
	return from + angleBetween(from, to) * progress;
}
