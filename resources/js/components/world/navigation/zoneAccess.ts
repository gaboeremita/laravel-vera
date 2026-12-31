import type { RegionLayout, Resident, Zone, ZoneAccess } from '../../../types/world.ts';

type Layout = RegionLayout | null | undefined;

/** Whether a value read from JSON is an object with fields, which a list or null isn't. */
export const isFields = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whether a value read from JSON is a text that isn't blank. */
export const isName = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const isNameList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isName);

/** The zone access JSON typed into the resident editor, or an error saying what is wrong with it. */
export function parseZoneAccess(text: string): { zoneAccess: ZoneAccess | null; error: string | null } {
	if (text.trim() === '') return { zoneAccess: null, error: null };
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return { zoneAccess: null, error: 'Not valid JSON' };
	}
	if (!isFields(value)) return { zoneAccess: null, error: 'Must be an object with "tags" and "zones"' };
	const unknownKeys = Object.keys(value).filter((key) => key !== 'tags' && key !== 'zones');
	if (unknownKeys.length > 0) return { zoneAccess: null, error: `Unknown key "${unknownKeys[0]}"; only "tags" and "zones" are allowed` };
	const tags = value.tags ?? [];
	const zones = value.zones ?? [];
	if (!isNameList(tags)) return { zoneAccess: null, error: '"tags" must be a list of names' };
	if (!isNameList(zones)) return { zoneAccess: null, error: '"zones" must be a list of names' };
	return { zoneAccess: { tags, zones }, error: null };
}

/** The area a resident keeps to on their own where they are: their area in their home region, none anywhere else. */
export function areaIn(resident: Resident, regionId: number | null | undefined): string[] {
	return resident.regionId === regionId ? resident.behaviorSettings?.area ?? [] : [];
}

/**
 * Whether a zone is one of the area's zones or lies inside one; any zone is
 * within an empty area. Mirrors the area rule in ApplyResidentZoneAccess.
 */
export function withinArea(layout: Layout, zoneId: string | null, area: string[] | null | undefined): boolean {
	if (!area || area.length === 0) return true;
	const zonesById = new Map((layout?.zones ?? []).map((zone) => [zone.id, zone]));
	const seen = new Set<string>();
	for (let zone = zonesById.get(zoneId ?? ''); zone && !seen.has(zone.id); zone = zonesById.get(zone.parentId ?? '')) {
		if (area.includes(zone.id)) return true;
		seen.add(zone.id);
	}
	return false;
}

/**
 * Whether a resident may go into a zone on their own. Access granted to a zone
 * covers every zone inside it; a private zone that nothing at or above it
 * opened for them keeps them out. Mirrors ApplyResidentZoneAccess on the server.
 */
export function canEnterZone(layout: Layout, zoneId: string | null, zoneAccess: ZoneAccess | null | undefined): boolean {
	const zonesById = new Map((layout?.zones ?? []).map((zone) => [zone.id, zone]));
	const chain: Zone[] = [];
	const seen = new Set<string>();
	for (let zone = zonesById.get(zoneId ?? ''); zone && !seen.has(zone.id); zone = zonesById.get(zone.parentId ?? '')) {
		seen.add(zone.id);
		chain.unshift(zone);
	}

	const tags = new Set((zoneAccess?.tags ?? []).map((tag) => tag.toLowerCase()));
	const zoneIds = new Set(zoneAccess?.zones ?? []);
	let granted = false;
	for (const zone of chain) {
		granted = granted || zoneIds.has(zone.id) || (zone.accessTags ?? []).some((tag) => tags.has(tag.toLowerCase()));
		if (zone.private && !granted) return false;
	}
	return true;
}
