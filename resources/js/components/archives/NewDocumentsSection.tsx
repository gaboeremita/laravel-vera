import { fileSize } from '../../utils/fileSize.ts';
import { TableCell } from '../common/Table.tsx';
import DocumentsPanel, { DocumentRow } from './DocumentsPanel.tsx';
import type { DraftingModelChoice } from './DocumentsPanel.tsx';

interface NewDocumentsSectionProps extends DraftingModelChoice {
	files: File[];
	onFilesChange: (files: File[]) => void;
	isSaving: boolean;
}

/** The files picked for an archive that doesn't exist yet, which are added when it is saved. One picked again replaces the earlier one. */
export default function NewDocumentsSection({ files, onFilesChange, isSaving, aiProviders, draftingModelId, onDraftingModelChange }: NewDocumentsSectionProps) {
	const without = (names: string[]) => files.filter(({ name }) => !names.includes(name));

	return (
		<DocumentsPanel
			aiProviders={aiProviders}
			count={files.length}
			columns={['Name', 'Size']}
			isSaving={isSaving}
			onPick={(picked) => onFilesChange([...without(picked.map(({ name }) => name)), ...picked])}
			draftingModelId={draftingModelId}
			onDraftingModelChange={onDraftingModelChange}
		>
			{files.map((file) => (
				<DocumentRow key={file.name} removeLabel={`Remove ${file.name}`} onRemove={() => onFilesChange(without([file.name]))}>
					<TableCell>{file.name}</TableCell>
					<TableCell>{fileSize(file.size)}</TableCell>
				</DocumentRow>
			))}
		</DocumentsPanel>
	);
}
