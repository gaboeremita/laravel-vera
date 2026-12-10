import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import ConversationList from '../components/chat/ConversationList.jsx';
import Header from '../components/Header.jsx';
import { api } from '../utils/api.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';

export default function ConversationsPage() {
	const { conversations, setConversations, addToast, assistantId} = useOutletContext();
	const navigate = useNavigate();

	const handleSelect = (id) => {
		navigate(`/assistants/${assistantId}/conversations/${id}`);
	};

	const handleNew = async () => {
		try {
			const res = await api.post(route('conversations.store', { assistant: assistantId }));
			const data = await res.json();
			setConversations((prev) => [data, ...prev]);
			navigate(`/assistants/${assistantId}/conversations/${data.id}`);
		} catch {
			addToast('Failed to create conversation', 'error');
		}
	};

	const handleDelete = async (id) => {
		setConversations((prev) => prev.filter((c) => c.id !== id));
	};

	const handleRename = async (id, title) => {
		try {
			await api.patch(route('conversations.update', { assistant: assistantId, conversation: id }), { title });
			setConversations((prev) =>
				prev.map((c) => (c.id === id ? { ...c, title } : c))
			);
		} catch (error) {
			console.error('Failed to rename conversation:', error);
		}
	};

	return (
		<>
			<Header settingsPath={`/assistants/${assistantId}/settings`}
				status={{ label: 'WAITING', color: 'text-info', dot: '●', blink: false }}
				counter={`CONVERSATIONS: ${conversations.length}`}
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => navigate('/assistants')}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">
					Conversations
				</span>
			</Header>

			<div className="flex-1 overflow-y-auto">
				<ConversationList
					assistantId={assistantId}
					conversations={conversations}
					onSelect={handleSelect}
					onNew={handleNew}
					onDelete={handleDelete}
					onRename={handleRename}
				/>
			</div>
		</>
	);
}