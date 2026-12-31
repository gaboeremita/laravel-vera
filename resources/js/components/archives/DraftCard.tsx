import { useState } from 'react';
import type { ReactNode } from 'react';
import { route } from 'ziggy-js';
import type { AddToast } from '../../hooks/useToast.ts';
import type { EntryDraft } from '../../types/archives.ts';
import { api, ensureOk } from '../../utils/api.ts';
import { toEntryFields, toEntryPayload } from '../../utils/archiveEntries.ts';
import { reportChange } from '../../utils/reportChange.ts';
import ConfirmationModal from '../common/ConfirmationModal.tsx';
import type { ModalOption } from '../common/ConfirmationModal.tsx';
import Markdown from '../common/Markdown.tsx';
import EntryFields from './EntryFields.tsx';

type ReplaceChoice = 'replace' | 'cancel';

interface DraftCardProps {
	draft: EntryDraft;
	routeParams: { archive: number | string; document: number | string };
	onResolved: () => Promise<unknown>;
	addToast: AddToast;
}

const REPLACE_OPTIONS: ModalOption<ReplaceChoice>[] = [
	{ label: 'REPLACE', value: 'replace', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

function Passage({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div>
			<p className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase mb-1">{label}</p>
			<div className="text-fg-2 text-sm">{children}</div>
		</div>
	);
}

/** An entry drafted from a document, next to the text it comes from and the closest entry of the archive. The user can edit it before accepting it. */
export default function DraftCard({ draft, routeParams, onResolved, addToast }: DraftCardProps) {
	const [fields, setFields] = useState(() => toEntryFields(draft));
	const [isBusy, setIsBusy] = useState(false);
	const [isReplacing, setIsReplacing] = useState(false);
	const { closestEntry, excerpt, excerptFound, unsupported } = draft;
	const params = { ...routeParams, draft: draft.id };
	const canAccept = !isBusy && fields.title.trim() !== '' && fields.content.trim() !== '';

	const accept = (replacedEntryId: number | null, success: string) => reportChange(addToast, { success, failure: 'Failed to accept the draft', setIsBusy }, async () => {
		await ensureOk(await api.post(route('archives.documents.drafts.accept', params), { ...toEntryPayload(fields), replacedEntryId }));
		await onResolved();
	});

	const reject = () => reportChange(addToast, { success: 'Draft rejected', failure: 'Failed to reject the draft', setIsBusy }, async () => {
		await ensureOk(await api.delete(route('archives.documents.drafts.destroy', params)));
		await onResolved();
	});

	const confirmReplace = (choice: ReplaceChoice) => {
		setIsReplacing(false);
		if (closestEntry && choice === 'replace') void accept(closestEntry.id, 'Entry replaced');
	};

	return (
		<article className="border border-line-1 bg-bg-1 rounded-md">
			<div className="grid gap-5 p-4 lg:grid-cols-2">
				<div className="space-y-3">
					<EntryFields entry={fields} onChange={(changes) => setFields((current) => ({ ...current, ...changes }))} />
				</div>
				<div className="space-y-4">
					{!excerptFound && <p className="text-danger text-sm">The source text below isn't in the document word for word.</p>}
					{unsupported.length > 0 && <p className="text-danger text-sm">Check these, which the source doesn't have: {unsupported.join(', ')}</p>}
					<Passage label="Source text"><Markdown>{excerpt}</Markdown></Passage>
					{closestEntry
						? <Passage label={`Closest entry: ${closestEntry.title}`}><p className="whitespace-pre-wrap">{closestEntry.content}</p></Passage>
						: <p className="text-fg-3 text-sm">No entry in the archive is close to this one.</p>}
				</div>
			</div>
			<div className="border-t border-line-1 px-4 py-3 flex items-center justify-end gap-3">
				<button type="button" onClick={() => void reject()} disabled={isBusy} className="text-danger/70 text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors mr-auto">REJECT</button>
				{closestEntry && <button type="button" onClick={() => setIsReplacing(true)} disabled={!canAccept} className="button-primary">REPLACE CLOSEST ENTRY</button>}
				<button type="button" onClick={() => void accept(null, 'Entry added')} disabled={!canAccept} className="button-success">ACCEPT</button>
			</div>

			{isReplacing && closestEntry && (
				<ConfirmationModal
					title="Replace entry"
					message={`Replace "${closestEntry.title}" with this draft? Its current text is lost.`}
					options={REPLACE_OPTIONS}
					onSelect={confirmReplace}
				/>
			)}
		</article>
	);
}
