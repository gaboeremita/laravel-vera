import veraAvatar from '../../../images/vera-avatar.png';

/** An assistant or NPC in a list. `children` goes under their description, and `action` beside the buttons. */
export default function AssistantCard({ assistant, onEdit, onDelete, action = null, children }) {
	return (
		<div className="border border-line-1 bg-bg-1 flex flex-col overflow-hidden rounded-md">
			<div className="flex gap-4 p-4">
				<div className="w-24 h-24 shrink-0 border border-line-1 overflow-hidden">
					<img
						src={assistant.image_url || veraAvatar}
						alt={assistant.name}
						onError={(event) => { event.currentTarget.src = veraAvatar; }}
						className="w-full h-full object-cover object-top"
					/>
				</div>
				<div className="flex-1 min-w-0">
					<h3 className="text-accent text-sm tracking-[0.05em] font-medium truncate">{assistant.name}</h3>
					<p className="text-fg-3 text-xs mt-1 line-clamp-3">{assistant.description || 'No description'}</p>
				</div>
			</div>

			{children}

			<div className="border-t border-line-1 px-4 py-3 flex items-center justify-between mt-auto">
				<div className="flex gap-2">
					<button type="button" onClick={onEdit} className="text-fg-3 text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-fg-1 transition-colors">EDIT</button>
					<button type="button" onClick={onDelete} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer">DELETE</button>
				</div>
				{action}
			</div>
		</div>
	);
}
