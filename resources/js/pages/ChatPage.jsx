import { Fragment, useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { Brain, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { stripForSpeech } from '../utils/parsers.js';
import { askedQuestions, withoutQuestions } from '../utils/questions.js';
import { playRecording, synthesizeSpeech } from '../utils/speech.js';
import { useConversationChat } from '../hooks/useConversationChat.js';
import useDraft from '../hooks/useDraft.js';
import useMcpActions from '../hooks/useMcpActions.js';
import { useVoiceMode } from '../hooks/useVoiceMode.js';
import AgentProgressIndicator from '../components/chat/AgentProgressIndicator.jsx';
import ChatMessage from '../components/chat/ChatMessage.jsx';
import ConversationTitle from '../components/chat/ConversationTitle.jsx';
import { AttachImageButton, AttachedImage } from '../components/chat/ImageAttachment.jsx';
import QuestionCard from '../components/chat/QuestionCard.jsx';
import McpActionRequests from '../components/mcp/McpActionRequests.jsx';
import Header from '../components/Header.jsx';

const LOAD_OLDER_WITHIN_PX = 100;

const STATUSES = {
	error: { label: 'ERROR', color: 'text-danger', dot: '●', blink: false },
	thinking: { label: 'THINKING', color: 'text-accent-3', dot: '●', blink: true },
	ready: { label: 'READY', color: 'text-success', dot: '●', blink: false },
};

function menuItemsFor(assistantId, conversationId) {
	const items = getAssistantMenuItems(assistantId);
	const memory = { label: 'Memory', to: `/assistants/${assistantId}/conversations/${conversationId}/memory`, icon: Brain };
	return [...items.slice(0, -1), memory, ...items.slice(-1)];
}

/** Plays one voice reply at a time, and none once the chat closes. */
function useReplyPlayer() {
	const player = useRef(null);

	useEffect(() => () => player.current?.pause(), []);

	const play = async (audio) => {
		player.current?.pause();
		player.current = await playRecording(audio);
	};

	return { play, pause: () => player.current?.pause() };
}

function Conversation({ conversationId }) {
	const navigate = useNavigate();
	const { assistantId, assistantName, setCurrentEmotion, setCurrentPose, emotionNames, poseNames, portraitType, addToast, conversations, renameConversation, setActiveConversationId } = useOutletContext();
	const [input, setInput] = useDraft(`chatDraft:${assistantId}:${conversationId}`);
	const [image, setImage] = useState(null);
	const [voiceMuted, setVoiceMuted] = useState(false);
	const scrollRef = useRef(null);
	const replies = useReplyPlayer();
	const title = conversations.find((conversation) => conversation.id === conversationId)?.title ?? '';

	const speak = async (reply, ttsInstructions) => {
		const text = stripForSpeech(reply);
		if (!text) return;
		try {
			await replies.play(await synthesizeSpeech(assistantId, text, ttsInstructions));
		} catch (error) {
			addToast(error.message || 'Failed to play voice response', 'error');
		}
	};

	const { messages, isLoaded, isLoading, hasError, isLoadingMore, sendMessage, loadOlderMessages } = useConversationChat({
		assistantId,
		conversationId,
		portraitType,
		poseNames,
		emotionNames,
		onPose: (name) => setCurrentPose({ name, triggerId: Date.now() }),
		onEmotion: setCurrentEmotion,
		onReply: (text, { voiceMode, ttsInstructions }) => { if (voiceMode && !voiceMuted) void speak(text, ttsInstructions); },
		onLoadError: () => navigate(`/assistants/${assistantId}/conversations`, { replace: true }),
		addToast,
	});
	const mcpActions = useMcpActions({ assistantId, messages, onAnswered: (line) => void sendMessage(line), addToast });

	useEffect(() => {
		setActiveConversationId(conversationId);
		return () => setActiveConversationId(null);
	}, [conversationId, setActiveConversationId]);

	useEffect(() => {
		scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages, mcpActions.isLatestLoaded]);

	const isReady = isLoaded && !isLoading && !mcpActions.isAnswering;
	const canSend = isReady && (input.trim() !== '' || image !== null);
	const send = (text, options) => {
		setImage(null);
		void sendMessage(text, { ...options, image });
	};
	const sendInput = () => {
		if (!canSend) return;
		send(input);
		setInput('');
	};

	const voice = useVoiceMode({ assistantId, onWords: (words) => { if (isReady) send(words, { voiceMode: true }); }, addToast });
	const toggleVoiceMode = () => {
		if (voice.isListening) replies.pause();
		void voice.toggle();
	};
	const toggleVoiceMuted = () => {
		if (!voiceMuted) replies.pause();
		setVoiceMuted(!voiceMuted);
	};

	const latest = messages.at(-1);
	const asked = askedQuestions(latest);

	const status = hasError ? 'error' : isLoading ? 'thinking' : 'ready';

	return (
		<>
			<Header
				settingsPath={`/assistants/${assistantId}/settings`}
				onBack={() => navigate(`/assistants/${assistantId}/conversations`)}
				status={STATUSES[status]}
				counter={`MESSAGES: ${messages.filter((message) => message.role !== 'system').length}`}
				menuItems={menuItemsFor(assistantId, conversationId)}
			>
				<ConversationTitle title={title} onRename={(newTitle) => void renameConversation(conversationId, newTitle)} />
			</Header>

			<div ref={scrollRef} onScroll={({ currentTarget }) => { if (currentTarget.scrollTop < LOAD_OLDER_WITHIN_PX) void loadOlderMessages(currentTarget); }} className="flex-1 overflow-y-auto p-5 space-y-4">
				{isLoadingMore && <div className="text-center text-fg-3 text-xs tracking-[0.1em] py-2">LOADING...</div>}
				{messages.map((message) => (
					<Fragment key={message.id}>
						<ChatMessage msg={asked && message === latest ? withoutQuestions(message) : message} assistantName={assistantName} />
						<McpActionRequests toolCalls={message.toolCalls} mcpActions={mcpActions} disabled={!isReady} />
					</Fragment>
				))}
				{asked && <QuestionCard key={latest.id} {...asked} disabled={!isReady} onAnswer={send} />}
				<AgentProgressIndicator assistantId={assistantId} conversationId={conversationId} active={isLoading} />
			</div>

			{image && <AttachedImage image={image} onRemove={() => setImage(null)} className="px-5" />}

			<div className="px-5 py-3 border-t border-line-1 flex gap-2 items-center shrink-0">
				<span className="text-fg-3 text-xs shrink-0">USER&gt;</span>
				<AttachImageButton onAttach={setImage} />
				<button
					type="button"
					onClick={toggleVoiceMode}
					title={voice.isListening ? 'Stop voice mode' : 'Start voice mode'}
					className={`transition-colors shrink-0 cursor-pointer ${voice.isSpeaking ? 'text-accent' : voice.isListening ? 'text-fg-1' : 'text-fg-3 hover:text-accent'}`}
				>
					{voice.isListening ? <Mic size={16} /> : <MicOff size={16} />}
				</button>
				{voice.isListening && (
					<button type="button" onClick={toggleVoiceMuted} title={voiceMuted ? 'Unmute voice replies' : 'Mute voice replies'} className="text-fg-3 hover:text-accent transition-colors shrink-0 cursor-pointer">
						{voiceMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
					</button>
				)}
				<input
					autoFocus
					type="text"
					value={input}
					onChange={(event) => setInput(event.target.value)}
					onKeyDown={(event) => { if (event.key === 'Enter') sendInput(); }}
					disabled={isLoading}
					placeholder={isLoading ? `${assistantName} is processing...` : 'Type something...'}
					className="flex-1 bg-transparent border-none outline-none text-fg-1 text-sm caret-accent placeholder:text-line-2"
				/>
				<button type="button" onClick={sendInput} disabled={!canSend} className="bg-transparent border border-line-2 text-accent text-[0.7rem] px-3 py-1.5 tracking-[0.1em] transition-all shrink-0 cursor-pointer disabled:text-line-2 disabled:cursor-default">
					SEND
				</button>
			</div>
		</>
	);
}

/** One conversation with an assistant. Each starts from scratch, so nothing of the previous one is left when switching. */
export default function ChatPage() {
	const { id } = useParams();
	return <Conversation key={id} conversationId={Number(id)} />;
}
