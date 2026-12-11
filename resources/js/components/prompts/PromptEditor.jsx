import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { DeleteConfirmation } from '../common/ConfirmationModal.jsx';
import { addKey, removeKey } from '../../utils/promptTree.js';
import AddKeyForm from './AddKeyForm.jsx';
import PromptNode from './PromptNode.jsx';

/** The sections of a prompt as a form. */
export default function PromptEditor({ sections, edit }) {
	const [sectionToDelete, setSectionToDelete] = useState(null);

	return (
		<div className="space-y-4">
			{!sections && (
				<div className="text-fg-3 text-sm text-center py-8">
					No prompt configured. Add a section to get started.
				</div>
			)}

			<AnimatePresence initial={false}>
				{Object.entries(sections ?? {}).map(([key, value]) => (
					<PromptNode key={key} path={[key]} value={value} edit={edit} onDelete={() => setSectionToDelete(key)} />
				))}
			</AnimatePresence>

			<AddKeyForm buttonLabel="+ ADD SECTION" nameLabel="Section Name" onAdd={(name, type) => edit(addKey, [], name, type)} className="p-4" buttonClassName="text-[0.75rem] py-3" />

			{sectionToDelete !== null && (
				<DeleteConfirmation
					title="Delete section"
					message={`Delete section "${sectionToDelete}"?`}
					onConfirm={() => {
						edit(removeKey, [sectionToDelete]);
						setSectionToDelete(null);
					}}
					onCancel={() => setSectionToDelete(null)}
				/>
			)}
		</div>
	);
}
