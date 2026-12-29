import { useCallback, useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../../../utils/api.js';
import { reportChange } from '../../../utils/reportChange.js';
import Accordion from '../../common/Accordion.jsx';
import { DeleteConfirmation } from '../../common/ConfirmationModal.jsx';
import { FormActions } from '../../common/FormButtons.jsx';
import TextAreaField from '../../common/fields/TextAreaField.jsx';
import TextField from '../../common/fields/TextField.jsx';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.js';
import useServerData from '../../../hooks/useServerData.js';

const NO_FACTS = { facts: [], toolsUnsupported: null };
const EMPTY_FACT = { topic: '', content: '', disclosure: '', relayResidentIds: [] };

function sameFact(a, b) {
	return a.topic === b.topic && a.content === b.content && a.disclosure === b.disclosure
		&& JSON.stringify([...a.relayResidentIds].sort()) === JSON.stringify([...b.relayResidentIds].sort());
}

function RelayPicker({ candidates, selectedIds, onChange }) {
	if (candidates.length === 0) {
		return <p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">No other residents in this world yet.</p>;
	}

	const toggle = (id) => onChange(selectedIds.includes(id) ? selectedIds.filter((selected) => selected !== id) : [...selectedIds, id]);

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

function FactForm({ fact, relayCandidates, saveLabel, onSave, onCancel }) {
	const [draft, setDraft] = useState(fact);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState(null);
	const dirty = !sameFact(draft, fact);
	const complete = draft.topic.trim() !== '' && draft.content.trim() !== '' && draft.disclosure.trim() !== '';
	const set = (field) => (value) => setDraft((current) => ({ ...current, [field]: value }));

	const save = async () => {
		setIsSaving(true);
		setError(null);
		try {
			await onSave(draft);
		} catch (saveError) {
			setError(saveError.message || 'Unable to save the fact');
		} finally {
			setIsSaving(false);
		}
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
			{error && <p className="text-danger text-xs">{error}</p>}
			<FormActions saveLabel={isSaving ? 'SAVING...' : saveLabel} canSave={dirty && complete && !isSaving} onSave={save} onCancel={onCancel} />
		</div>
	);
}

/**
 * The facts a resident holds: secrets they share in character, and the other
 * residents who can act on each once the player knows it.
 */
export default function ResidentFactsEditor({ worldId, resident, otherResidents, onFactsChange, addToast }) {
	const load = useCallback(async () => readJson(await api.get(route('worlds.residents.facts.index', { world: worldId, resident: resident.id }))), [worldId, resident.id]);
	const { data: { facts, toolsUnsupported }, setData, isLoading } = useServerData(load, { initial: NO_FACTS, failure: 'Failed to load facts', addToast });
	const [openId, setOpenId] = useState(null);
	const [isAdding, setIsAdding] = useState(false);
	const [deleting, setDeleting] = useState(null);
	const relayCandidates = otherResidents.map((other) => ({ id: other.id, name: other.assistant.name }));

	const changeFacts = (change) => {
		setData((current) => ({ ...current, facts: change(current.facts) }));
		onFactsChange?.();
	};

	const create = async (draft) => {
		const saved = await readJson(await api.post(route('worlds.residents.facts.store', { world: worldId, resident: resident.id }), draft));
		changeFacts((current) => [...current, saved].sort((a, b) => a.topic.localeCompare(b.topic)));
		setIsAdding(false);
	};

	const update = async (fact, draft) => {
		const saved = await readJson(await api.patch(route('worlds.residents.facts.update', { world: worldId, resident: resident.id, fact: fact.id }), draft));
		changeFacts((current) => current.map((item) => (item.id === saved.id ? saved : item)));
	};

	const destroy = () => reportChange(addToast, { failure: 'Unable to delete the fact' }, async () => {
		setDeleting(null);
		await ensureOk(await api.delete(route('worlds.residents.facts.destroy', { world: worldId, resident: resident.id, fact: deleting.id })));
		changeFacts((current) => current.filter((item) => item.id !== deleting.id));
	});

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
					<FactForm key={JSON.stringify(fact)} fact={fact} relayCandidates={relayCandidates} saveLabel="SAVE FACT" onSave={(draft) => update(fact, draft)} />
				</Accordion>
			))}
			{isAdding ? (
				<div className="border border-accent/30 bg-bg-1/40 p-3">
					<FactForm fact={EMPTY_FACT} relayCandidates={relayCandidates} saveLabel="ADD FACT" onSave={create} onCancel={() => setIsAdding(false)} />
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
					onConfirm={destroy}
					onCancel={() => setDeleting(null)}
				/>
			)}
		</div>
	);
}
