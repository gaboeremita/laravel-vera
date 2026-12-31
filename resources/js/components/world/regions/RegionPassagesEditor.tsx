import { useState } from 'react';
import Accordion from '../../common/Accordion.tsx';
import ConfirmationModal from '../../common/ConfirmationModal.tsx';
import PassageSelect from './PassageSelect.tsx';
import { passageKey, passageLabel, partnersByPassage } from '../../../utils/world/passages.ts';
import { useLinkPassageMutation } from '../../../store/world/regions.ts';
import type { PassageEnd, RegionPassages } from '../../../utils/world/passages.ts';
import type { Region } from '../../../types/world.ts';

interface RegionPassagesEditorProps {
	worldId: number;
	region: Region;
	regions: RegionPassages[];
	spawn: PassageEnd | null;
}

/** A link that takes its target away from the passage it was linked to. */
interface PendingLink {
	passageId: string;
	target: PassageEnd;
	previousPartner: PassageEnd;
}

export default function RegionPassagesEditor({ worldId, region, regions, spawn }: RegionPassagesEditorProps) {
	const [collapsed, setCollapsed] = useState(false);
	const [pendingLink, setPendingLink] = useState<PendingLink | null>(null);
	const [linkPassage] = useLinkPassageMutation();
	const passages = region.layout?.passages ?? [];
	const partners = partnersByPassage(regions);

	const saveLink = (passageId: string, target: PassageEnd | null) => void linkPassage({ worldId, regionId: region.id, passageId, target });

	const choose = (passageId: string, target: PassageEnd | null) => {
		const targetPartner = target ? partners.get(passageKey(target.regionId, target.passageId)) : null;
		const isThisPassage = targetPartner?.regionId === region.id && targetPartner.passageId === passageId;
		if (target && targetPartner && !isThisPassage) return setPendingLink({ passageId, target, previousPartner: targetPartner });
		saveLink(passageId, target);
	};

	return (
		<Accordion label="PASSAGES" collapsed={collapsed} onToggle={() => setCollapsed((current) => !current)} actions={<span className="text-fg-3 text-xs">{passages.length}</span>}>
			{passages.length === 0 ? (
				<p className="text-warning text-xs">⚠ This region's environment has no passage markers, so it cannot be reached.</p>
			) : (
				<div className="space-y-3">
					{passages.map((passage) => {
						const partner = partners.get(passageKey(region.id, passage.id)) ?? null;
						const isSpawn = spawn?.regionId === region.id && spawn?.passageId === passage.id;
						return (
							<div key={passage.id} className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-2 items-center">
								<p className="text-fg-1 text-sm">{isSpawn && <span className="text-accent" title="Spawn point">★ </span>}{passage.name}{!partner && <span className="text-warning"> ⚠</span>}</p>
								<PassageSelect regions={regions} value={partner} onChange={(target) => choose(passage.id, target)} emptyLabel="— unlinked —" exclude={passageKey(region.id, passage.id)} />
							</div>
						);
					})}
				</div>
			)}
			{pendingLink && (
				<ConfirmationModal
					title="Replace link"
					message={`${passageLabel(regions, pendingLink.target.regionId, pendingLink.target.passageId)} is linked to ${passageLabel(regions, pendingLink.previousPartner.regionId, pendingLink.previousPartner.passageId)}. Link it here instead? That passage will be unlinked.`}
					options={[{ label: 'LINK', value: 'confirm' }, { label: 'CANCEL', value: 'cancel', cancel: true }]}
					onSelect={(selected) => { const link = pendingLink; setPendingLink(null); if (selected === 'confirm') saveLink(link.passageId, link.target); }}
				/>
			)}
		</Accordion>
	);
}
