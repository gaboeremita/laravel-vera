import { useState } from 'react';
import { failureReason } from '../../../utils/failureReason.ts';
import Accordion from '../../common/Accordion.tsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.tsx';
import { FormActions } from '../../common/FormButtons.tsx';
import TextAreaField from '../../common/fields/TextAreaField.tsx';
import TextField from '../../common/fields/TextField.tsx';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.ts';
import { useDeleteFactMutation, useResidentFactsQuery, useSaveFactMutation } from '../../../store/world/facts.ts';
import type { FactDraft, ResidentFacts } from '../../../store/world/facts.ts';
import type { Fact, Resident } from '../../../types/world.ts';

interface RelayCandidate {
	id: number;
	name: string;
}

interface RelayPickerProps {
	candidates: RelayCandidate[];
	selectedIds: number[];
	onChange: (ids: number[]) => void;
}

interface FactFormProps {
	worldId: number;
	residentId: number;
	/** Null for a fact that isn't saved yet. */
	fact: Fact | null;
	relayCandidates: RelayCandidate[];
	onSaved?: () => void;
	onCancel?: () => void;
}

interface ResidentFactsEditorProps {
	worldId: number;
	resident: Resident;
	otherResidents: Resident[];
}

const NO_FACTS: ResidentFacts = { facts: [], toolsUnsupported: null };
const EMPTY_FACT: FactDraft = { topic: '', content: '', disclosure: '', relayResidentIds: [] };

function sameFact(a: FactDraft, b: FactDraft) {
	return a.topic === b.topic && a.content === b.content && a.disclosure === b.disclosure
		&& JSON.stringify([...a.relayResidentIds].sort()) === JSON.stringify([...b.relayResidentIds].sort());
}

function RelayPicker({ candidates, selectedIds, onChange }: RelayPickerProps) {
	if (candidates.length === 0) {
		return <p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">No other residents in this world yet.</p>;
	}

	const toggle = (id: number) => onChange(selectedIds.includes(id) ? selectedIds.filter((selected) => selected !== id) : [...selectedIds, id]);

	return (
		<div className="flex flex-wrap gap-2">
			{candidates.map((candidate) => {
				const selected = selectedIds.includes(candidate.id);
				return (
					<button
						key={candidate.id}
						type="button"
						aria-pressed={selected}
						onClick={() => toggle(candidate.id)}
						className={`text-xs px-3 py-1.5 border transition-colors cursor-pointer ${selected ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line-1 text-fg-2 hover:border-accent/40 hover:text-fg-1'}`}
					>
						{candidate.name}
					</button>
				);
			})}
		</div>
	);
}

function FactForm({ worldId, residentId, fact, relayCandidates, onSaved, onCancel }: FactFormProps) {
	const initial = fact ?? EMPTY_FACT;
	const [draft, setDraft] = useState<FactDraft>(initial);
	const [saveFact, { isLoading: isSaving, error }] = useSaveFactMutation();
	const dirty = !sameFact(draft, initial);
	const complete = draft.topic.trim() !== '' && draft.content.trim() !== '' && draft.disclosure.trim() !== '';
	const set = <Field extends keyof FactDraft>(field: Field) => (value: FactDraft[Field]) => setDraft((current) => ({ ...current, [field]: value }));

	const save = async () => {
		const { data: saved } = await saveFact({ worldId, residentId, factId: fact?.id ?? null, draft: { topic: draft.topic, content: draft.content, disclosure: draft.disclosure, relayResidentIds: draft.relayResidentIds } });
		if (saved) onSaved?.();
	};

	return (
		<div className="space-y-3">
			<TextField label="Topic" hint="(what it is about, the only part they see until the player knows it)" value={draft.topic} maxLength={120} onChange={set('topic')} />
			<TextAreaField label="Secret" value={draft.content} onChange={set('content')} />
			<TextAreaField label="When they share it" hint="(plain language, e.g. only in the chapel, for 50 credits)" value={draft.disclosure} rows={2} onChange={set('disclosure')} />
			<div>
				<p className={FIELD_LABEL}>Can be told by the player <span className="normal-case text-fg-3">(they know the topic and act on it once the player tells them)</span></p>
				<RelayPicker candidates={relayCandidates} selectedIds={draft.relayResidentIds} onChange={set('relayResidentIds')} />
			</div>
			{error && <p className="text-danger text-xs">{failureReason(error, 'Unable to save the fact')}</p>}
			<FormActions saveLabel={isSaving ? 'SAVING...' : fact ? 'SAVE FACT' : 'ADD FACT'} canSave={dirty && complete && !isSaving} onSave={() => void save()} onCancel={onCancel} />
		</div>
	);
}

/**
 * The facts a resident holds: secrets they share in character, and the other
 * residents who can act on each once the player knows it.
 */
export default function ResidentFactsEditor({ worldId, resident, otherResidents }: ResidentFactsEditorProps) {
	const ofResident = { worldId, residentId: resident.id };
	const { data: { facts, toolsUnsupported } = NO_FACTS, isLoading } = useResidentFactsQuery(ofResident);
	const [deleteFact] = useDeleteFactMutation();
	const [openId, setOpenId] = useState<number | null>(null);
	const [isAdding, setIsAdding] = useState(false);
	const [deleting, setDeleting] = useState<Fact | null>(null);
	const relayCandidates = otherResidents.map((other) => ({ id: other.id, name: other.assistant.name }));

	const remove = (fact: Fact) => {
		setDeleting(null);
		void deleteFact({ ...ofResident, factId: fact.id });
	};

	if (isLoading) return <p className="text-fg-3 text-xs">Loading facts...</p>;

	return (
		<div className="space-y-2">
			{toolsUnsupported && <p className="text-danger text-xs border border-danger/40 bg-danger/5 px-3 py-2">{toolsUnsupported}</p>}
			{facts.length === 0 && !isAdding && (
				<p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">Holds no facts. Add a secret they share only when the moment is right.</p>
			)}
			{facts.map((fact) => (
				<Accordion
					key={fact.id}
					title={fact.topic}
					collapsed={openId !== fact.id}
					onToggle={() => setOpenId((current) => (current === fact.id ? null : fact.id))}
					onDelete={() => setDeleting(fact)}
					badge={fact.usage > 0 ? <span className="text-fg-3 text-[0.65rem] tracking-[0.1em]">KNOWN IN {fact.usage} SESSION{fact.usage === 1 ? '' : 'S'}</span> : null}
				>
					<FactForm key={JSON.stringify(fact)} {...ofResident} fact={fact} relayCandidates={relayCandidates} />
				</Accordion>
			))}
			{isAdding ? (
				<div className="border border-accent/30 bg-bg-1/40 p-3">
					<FactForm {...ofResident} fact={null} relayCandidates={relayCandidates} onSaved={() => setIsAdding(false)} onCancel={() => setIsAdding(false)} />
				</div>
			) : (
				<button type="button" onClick={() => setIsAdding(true)} className="text-info text-[0.65rem] tracking-[0.1em] cursor-pointer hover:text-fg-1 transition-colors">
					+ ADD FACT
				</button>
			)}
			{deleting && (
				<DeleteConfirmation
					title="Delete fact"
					message={deleting.usage > 0
						? `Delete "${deleting.topic}"? The player knows it in ${deleting.usage} session${deleting.usage === 1 ? '' : 's'}; it will be forgotten there too.`
						: `Delete "${deleting.topic}"?`}
					onConfirm={() => remove(deleting)}
					onCancel={() => setDeleting(null)}
				/>
			)}
		</div>
	);
}
