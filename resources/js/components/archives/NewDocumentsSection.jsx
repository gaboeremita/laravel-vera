import { fileSize } from '../../utils/fileSize.js';
import { TableCell } from '../common/Table.jsx';
import DocumentsPanel, { DocumentRow } from './DocumentsPanel.jsx';

/** The files picked for an archive that doesn't exist yet, which are added when it is saved. One picked again replaces the earlier one. */
export default function NewDocumentsSection({ files, onFilesChange, isSaving, aiProviders, draftingModelId, onDraftingModelChange }) {
	const without = (names) => files.filter(({ name }) => !names.includes(name));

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
