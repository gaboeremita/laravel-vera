import { useCallback, useMemo } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import CitedMarkdown from '../components/chat/CitedMarkdown.jsx';
import Header from '../components/Header.jsx';
import { SourcesContext } from '../contexts/sources.js';
import useServerData from '../hooks/useServerData.js';
import useSources from '../hooks/useSources.js';
import { api, readJson } from '../utils/api.js';
import { pageStatus } from '../utils/pageStatus.js';

const partyNames = (conversation) => [conversation.owner?.name, conversation.counterpart?.name].filter(Boolean).join(' & ');

const loadConversations = async () => (await readJson(await api.get(route('conversation-browser.index')))).data;

/** The assistant in a chat of the user, or null when two assistants talk. */
function userChatAssistantOf(conversation) {
	const { owner, counterpart } = conversation ?? {};
	if (owner?.type === 'user') return counterpart;
	return counterpart?.type === 'user' ? owner : null;
}

function Placeholder({ children }) {
	return <div className="flex flex-1 items-center justify-center text-fg-3 text-sm tracking-[0.1em]">{children}</div>;
}

function Transcript({ conversationId, addToast }) {
	const navigate = useNavigate();
	const load = useCallback(async () => (await readJson(await api.get(route('conversation-browser.show', { conversation: conversationId })))).data, [conversationId]);
	const { data: conversation, isLoading } = useServerData(load, { initial: null, failure: 'Could not load the conversation', addToast });

	const charts = useMemo(() => conversation?.messages.flatMap((message) => message.charts), [conversation]);
	const userChatAssistant = userChatAssistantOf(conversation);
	const sources = useSources(userChatAssistant?.id, conversationId, addToast);

	if (isLoading) return <Placeholder>LOADING…</Placeholder>;
	if (!conversation) return <Placeholder>PICK A CONVERSATION</Placeholder>;

	return (
		<>
			<div className="flex items-center justify-between gap-3 border-b border-line-1 px-5 py-3">
				<p className="truncate text-fg-1 text-sm">{partyNames(conversation)}</p>
				{userChatAssistant && (
					<button type="button" onClick={() => navigate(`/assistants/${userChatAssistant.id}/conversations/${conversation.id}`)} className="text-fg-3 text-[0.7rem] tracking-[0.1em] hover:text-fg-1 cursor-pointer">OPEN CHAT</button>
				)}
			</div>
			<div className="flex-1 space-y-3 overflow-y-auto p-5 custom-scrollbar">
				<SourcesContext value={userChatAssistant ? sources : null}>
					{conversation.messages.map((message) => (
						<div key={message.id}>
							<p className="text-accent text-[0.65rem] tracking-[0.1em]">{(message.speaker?.name ?? 'Someone').toUpperCase()}&gt;</p>
							{message.speaker?.type === 'assistant'
								? <div className="text-fg-1 text-sm"><CitedMarkdown charts={charts}>{message.content}</CitedMarkdown></div>
								: <p className="whitespace-pre-wrap text-fg-1 text-sm">{message.content}</p>}
						</div>
					))}
				</SourcesContext>
			</div>
		</>
	);
}

/**
 * Every conversation the user can see: their own chats and the ones their
 * assistants have with each other, read-only.
 */
export default function AllConversationsPage() {
	const { conversationId } = useParams();
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { data: conversations, isLoading } = useServerData(loadConversations, { initial: [], failure: 'Could not load the conversations', addToast });

	return (
		<>
			<Header hideSettings onBack={() => navigate('/')} status={pageStatus({ isLoading })} counter={!isLoading ? `CONVERSATIONS: ${conversations.length}` : null}>
				<span className="text-fg-2 text-lg tracking-[0.05em]">Conversations</span>
			</Header>
			<div className="flex flex-1 min-h-0">
				<div className="w-80 shrink-0 overflow-y-auto border-r border-line-1 custom-scrollbar">
					{conversations.map((conversation) => (
						<button
							key={conversation.id}
							type="button"
							onClick={() => navigate(`/conversations/${conversation.id}`)}
							className={`block w-full border-b border-line-1 px-4 py-3 text-left transition-colors hover:bg-bg-1 cursor-pointer ${String(conversation.id) === conversationId ? 'bg-bg-1' : ''}`}
						>
							<p className="truncate text-accent text-sm tracking-[0.05em]">{partyNames(conversation)}</p>
							<p className="mt-1 truncate text-fg-3 text-[0.65rem] tracking-[0.1em]">
								{[conversation.world?.name, conversation.status === 'paused' ? 'STOPPED' : null, conversation.title].filter(Boolean).join(' · ')}
							</p>
						</button>
					))}
				</div>
				<div className="flex flex-1 min-w-0 flex-col">
					{conversationId ? <Transcript key={conversationId} conversationId={conversationId} addToast={addToast} /> : <Placeholder>PICK A CONVERSATION</Placeholder>}
				</div>
			</div>
		</>
	);
}
