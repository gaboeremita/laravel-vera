import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CitedMarkdown from '../components/chat/CitedMarkdown.tsx';
import Header from '../components/Header.tsx';
import { SourcesContext } from '../contexts/sources.ts';
import { useAllConversationsQuery, useTranscriptQuery } from '../store/conversationBrowser.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import type { ConversationSummary } from '../types/chat.ts';

const partyNames = (conversation: ConversationSummary) => [conversation.owner?.name, conversation.counterpart?.name].filter(Boolean).join(' & ');

/** The assistant in a chat of the user, or null when two assistants talk. */
function userChatAssistantOf(conversation: ConversationSummary | undefined) {
	if (!conversation) return null;
	const { owner, counterpart } = conversation;
	if (owner?.type === 'user') return counterpart;
	return counterpart?.type === 'user' ? owner : null;
}

function Placeholder({ children }: { children: ReactNode }) {
	return <div className="flex flex-1 items-center justify-center text-fg-3 text-sm tracking-[0.1em]">{children}</div>;
}

interface AssistantSourcesProps {
	assistantId: number;
	conversationId: number;
	children: ReactNode;
}

/** Lets the messages inside open the sources the assistant cites. */
function AssistantSources({ assistantId, conversationId, children }: AssistantSourcesProps) {
	const conversation = useMemo(() => ({ assistantId, conversationId }), [assistantId, conversationId]);

	return <SourcesContext value={conversation}>{children}</SourcesContext>;
}

function Transcript({ conversationId }: { conversationId: number }) {
	const navigate = useNavigate();
	const { data: conversation, isLoading } = useTranscriptQuery(conversationId);

	const charts = useMemo(() => conversation?.messages.flatMap((message) => message.charts), [conversation]);
	const userChatAssistant = userChatAssistantOf(conversation);

	if (isLoading) return <Placeholder>LOADING…</Placeholder>;
	if (!conversation) return <Placeholder>PICK A CONVERSATION</Placeholder>;

	const messages = conversation.messages.map((message) => (
		<div key={message.id}>
			<p className="text-accent text-[0.65rem] tracking-[0.1em]">{(message.speaker?.name ?? 'Someone').toUpperCase()}&gt;</p>
			{message.speaker?.type === 'assistant'
				? <div className="text-fg-1 text-sm"><CitedMarkdown charts={charts}>{message.content}</CitedMarkdown></div>
				: <p className="whitespace-pre-wrap text-fg-1 text-sm">{message.content}</p>}
		</div>
	));

	return (
		<>
			<div className="flex items-center justify-between gap-3 border-b border-line-1 px-5 py-3">
				<p className="truncate text-fg-1 text-sm">{partyNames(conversation)}</p>
				{userChatAssistant && (
					<button type="button" onClick={() => void navigate(`/assistants/${userChatAssistant.id}/conversations/${conversation.id}`)} className="text-fg-3 text-[0.7rem] tracking-[0.1em] hover:text-fg-1 cursor-pointer">OPEN CHAT</button>
				)}
			</div>
			<div className="flex-1 space-y-3 overflow-y-auto p-5 custom-scrollbar">
				{userChatAssistant
					? <AssistantSources assistantId={userChatAssistant.id} conversationId={conversationId}>{messages}</AssistantSources>
					: messages}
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
	const { data: conversations = [], isLoading } = useAllConversationsQuery();

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/')} status={pageStatus({ isLoading })} counter={!isLoading ? `CONVERSATIONS: ${conversations.length}` : null}>
				<span className="text-fg-2 text-lg tracking-[0.05em]">Conversations</span>
			</Header>
			<div className="flex flex-1 min-h-0">
				<div className="w-80 shrink-0 overflow-y-auto border-r border-line-1 custom-scrollbar">
					{conversations.map((conversation) => (
						<button
							key={conversation.id}
							type="button"
							onClick={() => void navigate(`/conversations/${conversation.id}`)}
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
					{conversationId ? <Transcript key={conversationId} conversationId={Number(conversationId)} /> : <Placeholder>PICK A CONVERSATION</Placeholder>}
				</div>
			</div>
		</>
	);
}
