import type { Floor, Outline, Point, RegionLayout, Zone } from '../../../types/world.ts';

type Layout = RegionLayout | null | undefined;

/** A zone as far as which zone holds it goes. */
interface NestedZone {
	id: string;
	parentId?: string | null;
}

export interface CrossingTracker {
	update: (zoneId: string | null, now: number) => { changed: boolean; announce: boolean };
}

export function floorAt(layout: Layout, y: number): Floor | null {
	return layout?.floors?.find((floor) => y >= floor.minY && y < floor.maxY) ?? null;
}

export function insideOutline(outline: Outline, x: number, z: number): boolean {
	let inside = false;
	let [xj, zj] = outline.at(-1) ?? [0, 0];
	for (const [xi, zi] of outline) {
		if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
		[xj, zj] = [xi, zi];
	}
	return inside;
}

/**
 * Whether two points are on the same floor; a world without floors, or a
 * point that isn't known, counts as the same floor.
 */
export function onSameFloor(layout: Layout, a: Point | null | undefined, b: Point | null | undefined): boolean {
	if (!a || !b || !(layout?.floors?.length)) return true;
	return (floorAt(layout, a.y)?.id ?? null) === (floorAt(layout, b.y)?.id ?? null);
}

/** The zone and its ancestors, outermost first. */
export function zoneChain(layout: Layout, zone: Zone): Zone[] {
	const zonesById = new Map((layout?.zones ?? []).map((candidate) => [candidate.id, candidate]));
	const chain = [zone];
	const seen = new Set([zone.id]);
	for (let parent = zonesById.get(zone.parentId ?? ''); parent && !seen.has(parent.id); parent = zonesById.get(parent.parentId ?? '')) {
		seen.add(parent.id);
		chain.push(parent);
	}
	return chain.reverse();
}

/** The zones in nesting order, each with how deep it sits. */
export function zoneTree<Nested extends NestedZone>(zones: Nested[]): { zone: Nested; depth: number }[] {
	const byParent = new Map<string | null, Nested[]>();
	zones.forEach((zone) => byParent.set(zone.parentId ?? null, [...(byParent.get(zone.parentId ?? null) ?? []), zone]));
	const known = new Set(zones.map((zone) => zone.id));
	const ordered: { zone: Nested; depth: number }[] = [];
	const walk = (parentId: string | null, depth: number): void => (byParent.get(parentId) ?? []).forEach((zone) => {
		ordered.push({ zone, depth });
		walk(zone.id, depth + 1);
	});
	walk(null, 0);
	zones.filter((zone) => zone.parentId && !known.has(zone.parentId)).forEach((zone) => ordered.push({ zone, depth: 0 }));
	return ordered;
}

/** The innermost zone containing the point, judged by height range and ground outline. */
export function zoneAt(layout: Layout, point: Point): Zone | null {
	const floor = floorAt(layout, point.y);
	let best: Zone | null = null;
	let bestDepth = -1;
	for (const zone of layout?.zones ?? []) {
		if (point.y < zone.minY || point.y > zone.maxY) continue;
		if (floor !== null && zone.floorId !== null && zone.floorId !== floor.id) continue;
		if (!insideOutline(zone.outline, point.x, point.z)) continue;
		const depth = zoneChain(layout, zone).length;
		if (depth > bestDepth) {
			best = zone;
			bestDepth = depth;
		}
	}
	return best;
}

/**
 * Tracks which zone the user is in and decides which crossings deserve a
 * title card: re-entering a zone left moments ago does not.
 */
export function createCrossingTracker({ debounceMs }: { debounceMs: number }): CrossingTracker {
	let current: string | null | undefined;
	const leftAt = new Map<string, number>();

	return {
		update(zoneId, now) {
			if (current === undefined) {
				current = zoneId;
				return { changed: true, announce: zoneId !== null };
			}
			if (zoneId === current) return { changed: false, announce: false };
			if (current !== null) leftAt.set(current, now);
			const recentlyLeft = zoneId !== null && now - (leftAt.get(zoneId) ?? -Infinity) < debounceMs;
			current = zoneId;
			return { changed: true, announce: zoneId !== null && !recentlyLeft };
		},
	};
}
