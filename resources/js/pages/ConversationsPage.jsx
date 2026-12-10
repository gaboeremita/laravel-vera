import { useNavigate, useOutletContext } from 'react-router-dom';
import SavedChatList from '../components/chat/SavedChatList.jsx';
import Header from '../components/Header.jsx';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { pageStatus } from '../utils/pageStatus.js';

export default function ConversationsPage() {
	const { assistantId, conversations, createConversation, renameConversation, deleteConversation } = useOutletContext();
	const navigate = useNavigate();

	const open = (id) => navigate(`/assistants/${assistantId}/conversations/${id}`);
	const openNew = async () => {
		const created = await createConversation();
		if (created) open(created.id);
	};

	return (
		<>
			<Header settingsPath={`/assistants/${assistantId}/settings`}
				status={pageStatus()}
				counter={`CONVERSATIONS: ${conversations.length}`}
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => navigate('/assistants')}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">
					Conversations
				</span>
			</Header>

			<div className="flex-1 overflow-y-auto">
				<SavedChatList
					noun="conversation"
					chats={conversations}
					untitled="Untitled"
					deleteMessage="This conversation will be permanently erased from The Bridge. Are you sure?"
					onSelect={open}
					onNew={openNew}
					onRename={renameConversation}
					onDelete={deleteConversation}
				/>
			</div>
		</>
	);
}
