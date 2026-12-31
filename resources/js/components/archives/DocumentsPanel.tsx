import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import type { SavedProvider } from '../../hooks/useProviders.ts';
import ModelSelect from '../ai/ModelSelect.tsx';
import IconButton from '../common/IconButton.tsx';
import { Table, TableCell, TableHead, TableHeader } from '../common/Table.tsx';
import { HiddenFileInput } from '../common/fields/UploadFields.tsx';

interface DocumentRowProps {
	removeLabel: string;
	onRemove: () => void;
	children: ReactNode;
}

export interface DraftingModelChoice {
	aiProviders: SavedProvider[];
	draftingModelId: number | null;
	onDraftingModelChange: (id: number | null) => void;
}

interface DocumentsPanelProps extends DraftingModelChoice {
	count: number;
	columns: string[];
	isLoading?: boolean;
	isSaving?: boolean;
	isAdding?: boolean;
	onPick: (files: File[]) => void;
	actions?: ReactNode;
	children: ReactNode;
}

/** A row of the panel's table, whose cells come before the button that takes the document away. */
export function DocumentRow({ removeLabel, onRemove, children }: DocumentRowProps) {
	return (
		<tr>
			{children}
			<TableCell>
				<IconButton label={removeLabel} tooltipSide="left" onClick={onRemove}>
					<Trash2 size={14} />
				</IconButton>
			</TableCell>
		</tr>
	);
}

/** A list of documents with the button that adds files to it and the model that drafts entries from them. `actions` are more buttons, and `children` are the rows. */
export default function DocumentsPanel({ count, columns, isLoading = false, isSaving = false, isAdding = false, onPick, aiProviders, draftingModelId, onDraftingModelChange, actions = null, children }: DocumentsPanelProps) {
	const inputRef = useRef<HTMLInputElement>(null);

	return (
		<section>
			<div className="flex items-center justify-between mb-3">
				<span className="text-fg-3 text-[0.7rem] tracking-[0.15em] uppercase">Documents ({count})</span>
				<div className="flex items-center gap-3">
					{actions}
					<button type="button" onClick={() => inputRef.current?.click()} disabled={isLoading || isSaving || isAdding} className="button-primary">
						{isAdding ? 'ADDING...' : 'ADD FILES'}
					</button>
				</div>
			</div>

			<div className="mb-3">
				<ModelSelect
					label="Drafting model"
					hint="(writes entries from the documents; needs tool calling)"
					emptyLabel="— choose a model —"
					providers={aiProviders}
					requiresTools
					value={draftingModelId}
					onChange={onDraftingModelChange}
				/>
			</div>

			{count > 0 ? (
				<Table>
					<TableHead>
						<tr>
							{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}
							<TableHeader />
						</tr>
					</TableHead>
					<tbody>{children}</tbody>
				</Table>
			) : (
				<p className="text-fg-3 text-sm text-center py-8">{isLoading ? 'Loading...' : 'No documents yet. Add .md files, or a .zip or .rar with them inside.'}</p>
			)}

			<HiddenFileInput ref={inputRef} accept=".md,.zip,.rar" multiple onPick={onPick} />
		</section>
	);
}
