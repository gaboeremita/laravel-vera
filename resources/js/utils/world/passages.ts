/** A region as far as its passages go, with the ones linked to others. */
export interface RegionPassages {
	id: number;
	name: string;
	passages: { id: string; name: string }[];
	links?: { passageId: string; targetRegionId: number; targetPassageId: string }[];
}

export interface PassageEnd {
	regionId: number;
	passageId: string;
}

export function passageKey(regionId: number, passageId: string): string {
	return `${regionId}:${passageId}`;
}

export function passageLabel(regions: RegionPassages[], regionId: number, passageId: string): string {
	const region = regions.find((candidate) => candidate.id === regionId);
	const passage = region?.passages.find((candidate) => candidate.id === passageId);
	return region && passage ? `${region.name} – ${passage.name}` : passageId;
}

export function partnersByPassage(regions: RegionPassages[]): Map<string, PassageEnd> {
	const partners = new Map<string, PassageEnd>();
	for (const region of regions) {
		for (const link of region.links ?? []) partners.set(passageKey(region.id, link.passageId), { regionId: link.targetRegionId, passageId: link.targetPassageId });
	}
	return partners;
}
