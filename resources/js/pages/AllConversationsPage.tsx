import { useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import CitedMarkdown from '../components/chat/CitedMarkdown.tsx';
import Header from '../components/Header.tsx';
import { SourcesContext } from '../contexts/sources.ts';
import useServerData from '../hooks/useServerData.ts';
import useSources from '../hooks/useSources.ts';
import { api, readJson } from '../utils/api.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import type { AddToast } from '../hooks/useToast.ts';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';
import type { ConversationSummary, ConversationTranscript } from '../types/chat.ts';

const partyNames = (conversation: ConversationSummary) => [conversation.owner?.name, conversation.counterpart?.name].filter(Boolean).join(' & ');

const loadConversations = async () => (await readJson<{ data: ConversationSummary[] }>(await api.get(route('conversation-browser.index')))).data;

/** The assistant in a chat of the user, or null when two assistants talk. */
function userChatAssistantOf(conversation: ConversationSummary | null) {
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
	conversationId: number | string;
	addToast: AddToast;
	children: ReactNode;
}

/** Lets the messages inside open the sources the assistant cites. */
function AssistantSources({ assistantId, conversationId, addToast, children }: AssistantSourcesProps) {
	return <SourcesContext value={useSources(assistantId, conversationId, addToast)}>{children}</SourcesContext>;
}

interface TranscriptProps {
	conversationId: number | string;
	addToast: AddToast;
}

function Transcript({ conversationId, addToast }: TranscriptProps) {
	const navigate = useNavigate();
	const load = useCallback(async () => (await readJson<{ data: ConversationTranscript }>(await api.get(route('conversation-browser.show', { conversation: conversationId })))).data, [conversationId]);
	const { data: conversation, isLoading } = useServerData<ConversationTranscript | null>(load, { initial: null, failure: 'Could not load the conversation', addToast });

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
					? <AssistantSources assistantId={userChatAssistant.id} conversationId={conversationId} addToast={addToast}>{messages}</AssistantSources>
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
	const { addToast } = useOutletContext<LayoutContext>();
	const { data: conversations, isLoading } = useServerData(loadConversations, { initial: [], failure: 'Could not load the conversations', addToast });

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
					{conversationId ? <Transcript key={conversationId} conversationId={conversationId} addToast={addToast} /> : <Placeholder>PICK A CONVERSATION</Placeholder>}
				</div>
			</div>
		</>
	);
}
