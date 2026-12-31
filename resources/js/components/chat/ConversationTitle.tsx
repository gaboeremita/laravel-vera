import { useState } from 'react';
import { Pencil } from 'lucide-react';
import TitleField from './TitleField.tsx';

/** The open conversation's title in the header, with a button to rename it. */
export default function ConversationTitle({ title, onRename }: { title: string; onRename: (title: string) => void }) {
	const [isEditing, setIsEditing] = useState(false);

	const finish = (renamed: string | null) => {
		setIsEditing(false);
		if (renamed) onRename(renamed);
	};

	if (isEditing) return <TitleField title={title} label="Conversation title" onFinish={finish} className="text-fg-2 text-sm tracking-[0.05em] max-w-xs" />;

	return (
		<span className="flex items-center gap-2">
			<span className="text-fg-2 text-sm tracking-[0.05em] truncate max-w-xs">// {title}</span>
			<button type="button" onClick={() => setIsEditing(true)} aria-label="Rename the conversation" className="text-fg-2/30 hover:text-accent transition-colors cursor-pointer">
				<Pencil size={12} />
			</button>
		</span>
	);
}
