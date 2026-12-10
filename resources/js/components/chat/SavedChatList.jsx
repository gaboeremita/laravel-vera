import { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { DeleteConfirmation } from '../common/ConfirmationModal.jsx';
import { timeAgo } from '../../utils/timeAgo.js';
import TitleField from './TitleField.jsx';

const COLUMNS = ['select', 'edit', 'delete'];

function Underlined({ isActive, activeClass, children }) {
	return <span className={`pb-0.5 border-b-2 transition-all duration-150 ${isActive ? activeClass : 'border-transparent'}`}>{children}</span>;
}

function iconButtonClass(isRowActive, isActive, { active, inActiveRow, idle }) {
	const look = isActive ? active : `${isRowActive ? inActiveRow : idle} border-transparent`;
	return `shrink-0 cursor-pointer pb-0.5 border-b-2 transition-all duration-150 ${look}`;
}

/** `activeColumn` is the button the keyboard is on in this row, or null while it is on another row. */
function ChatRow({ chat, number, untitled, activeColumn, isEditing, onHover, onAct, onFinishEditing }) {
	const isActive = activeColumn !== null;

	return (
		<div
			onMouseEnter={() => onHover()}
			className={`flex items-center gap-3 px-2 py-1.5 text-[0.8rem] transition-colors duration-150 ${isActive ? 'text-accent' : 'text-fg-3'}`}
		>
			<span className="w-4 shrink-0">{isActive ? '›' : ' '}</span>

			{isEditing ? (
				<TitleField title={chat.title ?? ''} label="Title" onFinish={onFinishEditing} className="flex-1 text-accent text-[0.8rem]" />
			) : (
				<>
					<button onClick={() => onAct('select')} onMouseEnter={() => onHover('select')} className="text-left cursor-pointer min-w-0 shrink">
						{number}. <Underlined isActive={activeColumn === 'select'} activeClass="border-accent">{chat.title || untitled}</Underlined>
					</button>
					<button
						aria-label="Rename"
						onClick={() => onAct('edit')}
						onMouseEnter={() => onHover('edit')}
						className={iconButtonClass(isActive, activeColumn === 'edit', { active: 'text-accent border-accent', inActiveRow: 'text-accent/50', idle: 'text-accent/20' })}
					>
						<Pencil size={14} />
					</button>
					<span className="flex-1" />
				</>
			)}

			<span className="text-[0.65rem] shrink-0 text-fg-3">{timeAgo(chat.updated_at)}</span>

			<button
				aria-label="Delete"
				onClick={() => onAct('delete')}
				onMouseEnter={() => onHover('delete')}
				className={iconButtonClass(isActive, activeColumn === 'delete', { active: 'text-danger border-danger', inActiveRow: 'text-danger', idle: 'text-danger/30' })}
			>
				<Trash2 size={14} />
			</button>
		</div>
	);
}

/**
 * The user's conversations or sessions, to open, rename or delete with the
 * mouse or the arrow keys, with a last row that starts a new one. `noun` says
 * what they are.
 */
export default function SavedChatList({ noun, chats, untitled, emptyMessage = null, deleteMessage, canStartNew = true, onSelect, onNew, onRename, onDelete }) {
	const [activeRow, setActiveRow] = useState(0);
	const [activeColumn, setActiveColumn] = useState('select');
	const [pendingDeleteId, setPendingDeleteId] = useState(null);
	const [editingId, setEditingId] = useState(null);
	const listRef = useRef(null);
	const isOnNew = activeRow >= chats.length;

	useEffect(() => {
		listRef.current?.focus();
	}, []);

	const moveTo = (row, column = activeColumn) => {
		setActiveRow(row);
		setActiveColumn(row >= chats.length ? 'select' : column);
	};

	const act = (chat, column) => {
		if (column === 'delete') setPendingDeleteId(chat.id);
		else if (column === 'edit') setEditingId(chat.id);
		else onSelect(chat.id);
	};

	const finishEditing = (renamed) => {
		setEditingId(null);
		if (renamed) void onRename(editingId, renamed);
		listRef.current?.focus();
	};

	const confirmDelete = () => {
		setPendingDeleteId(null);
		setActiveColumn('select');
		void onDelete(pendingDeleteId);
		listRef.current?.focus();
	};

	const handleKeyDown = (event) => {
		if (pendingDeleteId !== null) return;
		const rowCount = chats.length + 1;
		const steps = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 };
		const step = steps[event.key];

		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') moveTo((Math.min(activeRow, chats.length) + step + rowCount) % rowCount);
		else if (step && !isOnNew) setActiveColumn(COLUMNS[(COLUMNS.indexOf(activeColumn) + step + COLUMNS.length) % COLUMNS.length]);
		else if (event.key === 'Enter' && !isOnNew) act(chats[activeRow], activeColumn);
		else if (event.key === 'Enter' && canStartNew) void onNew();
		else if (!step && event.key !== 'Enter') return;
		event.preventDefault();
	};

	return (
		<div className="p-6 focus:outline-none relative" tabIndex={0} onKeyDown={handleKeyDown} ref={listRef}>
			<div className="text-accent text-[0.8rem] font-bold tracking-[0.15em] uppercase mb-1">Select {noun}</div>
			<div className="text-[#1a1a2e] text-[0.7rem] mb-4">─────────────────────────────────</div>

			{chats.length === 0 && emptyMessage && <div className="text-fg-3 text-[0.75rem] mb-4">{emptyMessage}</div>}

			{chats.map((chat, row) => (
				<ChatRow
					key={chat.id}
					chat={chat}
					number={row + 1}
					untitled={untitled}
					activeColumn={row === activeRow ? activeColumn : null}
					isEditing={chat.id === editingId}
					onHover={(column) => moveTo(row, column)}
					onAct={(column) => act(chat, column)}
					onFinishEditing={finishEditing}
				/>
			))}

			<button
				onClick={() => void onNew()}
				disabled={!canStartNew}
				onMouseEnter={() => moveTo(chats.length)}
				className={`w-full text-left px-2 py-1.5 flex items-center gap-3 text-[0.8rem] cursor-pointer transition-colors duration-150 mt-2 disabled:opacity-40 disabled:cursor-default ${isOnNew ? 'text-success' : 'text-success/40'}`}
			>
				<span className="w-4 shrink-0">{isOnNew ? '›' : ' '}</span>
				<span>+ <Underlined isActive={isOnNew} activeClass="border-success">New {noun}</Underlined></span>
			</button>

			<div className="text-fg-3 text-[0.65rem] mt-6 tracking-[0.1em]">Enter to select · ↑↓ navigate · ←→ select/rename/delete</div>

			{pendingDeleteId !== null && (
				<DeleteConfirmation title={`Delete ${noun}`} message={deleteMessage} onConfirm={confirmDelete} onCancel={() => setPendingDeleteId(null)} />
			)}
		</div>
	);
}
