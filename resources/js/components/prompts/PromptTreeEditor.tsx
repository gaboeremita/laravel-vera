import type { ReactNode } from 'react';
import type { PromptTree } from '../../hooks/usePromptTree.ts';
import { SaveButton } from '../common/FormButtons.tsx';
import PromptEditor from './PromptEditor.tsx';

interface PromptTreeEditorProps {
	promptTree: PromptTree;
	heading?: ReactNode;
	jsonRows?: number;
}

/**
 * Edits a prompt from `usePromptTree` as a form or as JSON. `heading` goes to the
 * left of the buttons that switch between the two.
 */
export default function PromptTreeEditor({ promptTree, heading = null, jsonRows = 10 }: PromptTreeEditorProps) {
	const { sections, edit, isEditingJson, jsonText, jsonError, editJson, openJson, closeJson, save, isSaving } = promptTree;
	const modes: [label: string, isActive: boolean, open: () => void][] = [['Manual', !isEditingJson, closeJson], ['Paste JSON', isEditingJson, openJson]];

	return (
		<div>
			<div className="flex items-center justify-between mb-2">
				{heading ?? <span />}
				<div className="flex gap-1">
					{modes.map(([label, isActive, open]) => (
						<button
							key={label}
							type="button"
							aria-pressed={isActive}
							onClick={() => { if (!isActive) open(); }}
							className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border transition-colors cursor-pointer ${isActive ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}
						>
							{label}
						</button>
					))}
				</div>
			</div>

			{isEditingJson ? (
				<div>
					<textarea
						value={jsonText ?? ''}
						onChange={(event) => editJson(event.target.value)}
						rows={jsonRows}
						placeholder="{}"
						aria-label="Prompt as JSON"
						className={`w-full bg-bg-1 border text-accent text-sm px-3 py-2 outline-none transition-colors resize-y font-mono ${jsonError ? 'border-danger' : 'border-line-1 focus:border-accent/50'}`}
					/>
					{jsonError && <p className="text-danger text-[0.65rem] mt-1">{jsonError}</p>}
				</div>
			) : (
				<PromptEditor sections={sections} edit={edit} />
			)}

			{save && (sections || isEditingJson) && (
				<div className="flex justify-end mt-3">
					<SaveButton onClick={() => void save()} disabled={Boolean(jsonError) || isSaving} className="px-6">
						{isSaving ? 'SAVING...' : 'SAVE PROMPT'}
					</SaveButton>
				</div>
			)}
		</div>
	);
}
