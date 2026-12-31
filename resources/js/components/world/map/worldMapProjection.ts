import type { Floor, GroundPoint, RegionLayout, Zone } from '../../../types/world.ts';

/** The part of a floor a map shows. */
export interface MapBounds {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
}

/** A place on a map, in its own units. */
interface MapPoint {
	x: number;
	y: number;
}

interface LabelPlace {
	labelX: number;
	labelY: number;
}

type Layout = RegionLayout | null | undefined;

export const PLAN_CUT_HEIGHT = 2.2;
const BOUNDS_PADDING = 1.5;

export function floorForHeight(layout: Layout, y: number): Floor | null {
	return layout?.floors?.find((floor) => y >= floor.minY && y < floor.maxY) ?? null;
}

export function zonesOnFloor(layout: Layout, floorId: string | null): Zone[] {
	return (layout?.zones ?? []).filter((zone) => floorId === null || zone.floorId === floorId);
}

/** The rooms named on a floor's map: every zone except those holding other zones on that floor, whose name would cover their rooms. */
export function labelledZones(layout: Layout, floorId: string | null): Zone[] {
	const zones = zonesOnFloor(layout, floorId);
	const parentIds = new Set(zones.map((zone) => zone.parentId).filter(Boolean));
	return zones.filter((zone) => !parentIds.has(zone.id));
}

export function floorBounds(layout: Layout, floorId: string | null): MapBounds | null {
	const points = zonesOnFloor(layout, floorId).flatMap((zone) => zone.outline);
	if (points.length === 0) return null;
	const xs = points.map(([x]) => x);
	const zs = points.map(([, z]) => z);
	return {
		minX: Math.min(...xs) - BOUNDS_PADDING,
		maxX: Math.max(...xs) + BOUNDS_PADDING,
		minZ: Math.min(...zs) - BOUNDS_PADDING,
		maxZ: Math.max(...zs) + BOUNDS_PADDING,
	};
}

export function floorGroundHeight(layout: Layout, floorId: string | null, fallback = 0): number {
	const heights = zonesOnFloor(layout, floorId).map((zone) => zone.entry.y).sort((a, b) => a - b);
	return heights[Math.floor(heights.length / 2)] ?? fallback;
}

/** Metres the corner map shows across, around the user. */
export const MINIMAP_SPAN = 50;

function windowAxis(min: number, max: number, center: number, span: number): [min: number, max: number] {
	if (max - min <= span) {
		const middle = (min + max) / 2;
		return [middle - span / 2, middle + span / 2];
	}
	const start = Math.min(Math.max(center - span / 2, min), max - span);
	return [start, start + span];
}

/**
 * The part of a floor the corner map shows: a square around the point, kept
 * inside the floor, or the whole floor when it fits in that square.
 */
export function minimapWindow(bounds: MapBounds, point: GroundPoint | null | undefined, span = MINIMAP_SPAN): MapBounds {
	if (bounds.maxX - bounds.minX <= span && bounds.maxZ - bounds.minZ <= span) return bounds;
	const [minX, maxX] = windowAxis(bounds.minX, bounds.maxX, point?.x ?? (bounds.minX + bounds.maxX) / 2, span);
	const [minZ, maxZ] = windowAxis(bounds.minZ, bounds.maxZ, point?.z ?? (bounds.minZ + bounds.maxZ) / 2, span);
	return { minX, maxX, minZ, maxZ };
}

export function projectToMap(point: GroundPoint, bounds: MapBounds, size: { width: number; height: number }): MapPoint {
	return {
		x: ((point.x - bounds.minX) / (bounds.maxX - bounds.minX)) * size.width,
		y: ((point.z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * size.height,
	};
}

export function spreadLabels<Marker extends MapPoint>(markers: Marker[], minSpacing: number): (Marker & LabelPlace)[] {
	const placed: (Marker & LabelPlace)[] = [];
	for (const marker of [...markers].sort((a, b) => a.y - b.y || a.x - b.x)) {
		let labelY = marker.y;
		while (placed.some((other) => Math.abs(other.labelX - marker.x) < minSpacing && Math.abs(other.labelY - labelY) < minSpacing)) {
			labelY += minSpacing;
		}
		placed.push({ ...marker, labelX: marker.x, labelY });
	}
	return placed;
}

/** Pushes wide labels down until none overlaps another; each label carries its width, all share one height. */
export function spreadWideLabels<Label extends MapPoint & { width: number }>(labels: Label[], height: number): (Label & LabelPlace)[] {
	const placed: (Label & LabelPlace)[] = [];
	for (const label of [...labels].sort((a, b) => a.y - b.y || a.x - b.x)) {
		let labelY = label.y;
		const overlaps = (other: Label & LabelPlace) => Math.abs(other.labelX - label.x) < (other.width + label.width) / 2 && Math.abs(other.labelY - labelY) < height;
		while (placed.some(overlaps)) {
			labelY += height;
		}
		placed.push({ ...label, labelX: label.x, labelY });
	}
	return placed;
}
