import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { EditPrompt } from '../../hooks/usePromptTree.ts';
import Accordion from '../common/Accordion.tsx';
import TextAreaField from '../common/fields/TextAreaField.tsx';
import TextField from '../common/fields/TextField.tsx';
import { FIELD_INPUT, FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import { addKey, addListItem, removeKey, removeListItem, renameKey, setValue, updateListItem } from '../../utils/promptTree.ts';
import type { PromptPath, PromptValue } from '../../utils/promptTree.ts';
import AddKeyForm from './AddKeyForm.tsx';

interface NodeProps {
	path: PromptPath;
	edit: EditPrompt;
}

interface PromptNodeProps extends NodeProps {
	value: PromptValue;
	onDelete: () => void;
}

/** The name is applied when the field loses focus, because a renamed node starts again closed. */
function KeyNameField({ name, onRename }: { name: string; onRename: (name: string) => void }) {
	const [draft, setDraft] = useState(name);

	const apply = () => {
		const trimmed = draft.trim();
		if (trimmed && trimmed !== name) onRename(trimmed);
		setDraft(name);
	};

	return <TextField label="Key" value={draft} onChange={setDraft} onBlur={apply} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

function ListItems({ path, items, edit }: NodeProps & { items: string[] }) {
	return (
		<div className="space-y-2">
			<p className={FIELD_LABEL}>Items ({items.length})</p>
			{items.map((item, index) => (
				<div key={index} className="flex gap-2">
					<textarea
						value={item}
						onChange={(event) => edit(updateListItem, path, index, event.target.value)}
						rows={2}
						aria-label={`Item ${index + 1}`}
						className={`${FIELD_INPUT} resize-none`}
					/>
					<button
						type="button"
						onClick={() => edit(removeListItem, path, index)}
						aria-label={`Remove item ${index + 1}`}
						className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer self-start pt-2"
					>
						✕
					</button>
				</div>
			))}
			<button
				type="button"
				onClick={() => edit(addListItem, path)}
				className="w-full text-[0.7rem] tracking-[0.1em] py-2 border border-dashed border-line-1 text-success cursor-pointer hover:border-success/50 hover:bg-bg-1 transition-colors"
			>
				+ ADD ITEM
			</button>
		</div>
	);
}

function ChildNodes({ path, entries, edit }: NodeProps & { entries: [key: string, value: PromptValue][] }) {
	return (
		<>
			<div className="space-y-2">
				<AnimatePresence initial={false}>
					{entries.map(([key, value]) => (
						<PromptNode key={key} path={[...path, key]} value={value} edit={edit} onDelete={() => edit(removeKey, [...path, key])} />
					))}
				</AnimatePresence>
			</div>
			<AddKeyForm buttonLabel="+ ADD KEY" nameLabel="New Key Name" onAdd={(name, type) => edit(addKey, path, name, type)} />
		</>
	);
}

/** One section or key of a prompt: a text, a list of texts, or an object of further keys. */
export default function PromptNode({ path, value, edit, onDelete }: PromptNodeProps) {
	const [collapsed, setCollapsed] = useState(true);
	const name = path.at(-1) as string;
	const isText = typeof value === 'string';
	const count = isText ? null : Object.keys(value).length;

	return (
		<Accordion
			label={path.length === 1 ? 'SECTION' : 'KEY'}
			title={isText ? name : `${name} (${count})`}
			collapsed={collapsed}
			onToggle={() => setCollapsed(!collapsed)}
			onDelete={onDelete}
		>
			<KeyNameField name={name} onRename={(newName) => edit(renameKey, path, newName)} />
			{isText && <TextAreaField label="Value" value={value} onChange={(text) => edit(setValue, path, text)} />}
			{Array.isArray(value) && <ListItems path={path} items={value} edit={edit} />}
			{!isText && !Array.isArray(value) && <ChildNodes path={path} entries={Object.entries(value)} edit={edit} />}
		</Accordion>
	);
}
