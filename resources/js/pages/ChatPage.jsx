import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { Brain, Volume2, VolumeX } from 'lucide-react';
import { SourcesContext } from '../contexts/sources.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { shownCharts, unplacedCharts } from '../utils/charts.js';
import { focusAtEnd } from '../utils/focusAtEnd.js';
import { addWords, stripForSpeech } from '../utils/parsers.js';
import { askedQuestions, withoutQuestions } from '../utils/questions.js';
import { playRecording, synthesizeSpeech } from '../utils/speech.js';
import { useConversationChat } from '../hooks/useConversationChat.js';
import { useDictationField } from '../hooks/useDictation.js';
import useDraft from '../hooks/useDraft.js';
import useLiveReply from '../hooks/useLiveReply.js';
import useMcpActions from '../hooks/useMcpActions.js';
import useSources from '../hooks/useSources.js';
import useSubagents from '../hooks/useSubagents.js';
import useToolCallsSoFar from '../hooks/useToolCallsSoFar.js';
import { useSpeechInput } from '../hooks/useSpeechInput.js';
import ChatMessage from '../components/chat/ChatMessage.jsx';
import ConversationTitle from '../components/chat/ConversationTitle.jsx';
import MessageBar from '../components/chat/MessageBar.jsx';
import QuestionCard from '../components/chat/QuestionCard.jsx';
import ReportExportCard from '../components/chat/ReportExportCard.jsx';
import { VoiceModeButton } from '../components/chat/SpeechButtons.jsx';
import SubagentCards from '../components/chat/SubagentCards.jsx';
import IconButton from '../components/common/IconButton.jsx';
import Chart from '../components/common/charts/Chart.jsx';
import McpActionRequests from '../components/mcp/McpActionRequests.jsx';
import Header from '../components/Header.jsx';

const LOAD_OLDER_WITHIN_PX = 100;
const AT_BOTTOM_WITHIN_PX = 40;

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
	const [isPlaying, setIsPlaying] = useState(false);

	useEffect(() => () => player.current?.pause(), []);

	const play = async (audio) => {
		player.current?.pause();
		const started = await playRecording(audio);
		player.current = started;
		setIsPlaying(true);
		// A recording that reaches its end pauses as well.
		started.addEventListener('pause', () => { if (player.current === started) setIsPlaying(false); }, { once: true });
	};

	return { isPlaying, play, pause: () => player.current?.pause() };
}

function Conversation({ conversationId }) {
	const navigate = useNavigate();
	const { assistantId, assistantName, setCurrentEmotion, setCurrentPose, setLoopingPose, emotionNames, poseNames, portraitType, addToast, conversations, renameConversation, setActiveConversationId } = useOutletContext();
	const [input, setInput] = useDraft(`chatDraft:${assistantId}:${conversationId}`);
	const [image, setImage] = useState(null);
	const [voiceMuted, setVoiceMuted] = useState(false);
	const scrollRef = useRef(null);
	const isAtBottom = useRef(true);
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

	const { messages, requestedReportExport, isLoaded, isLoading, startedAt, hasError, isLoadingMore, sendMessage, loadOlderMessages } = useConversationChat({
		assistantId,
		conversationId,
		portraitType,
		poseNames,
		emotionNames,
		onPose: (name) => setCurrentPose({ name, triggerId: Date.now() }),
		onEmotion: setCurrentEmotion,
		onReply: (text, { voiceMode, ttsInstructions }) => { if (voiceMode && !voiceMuted) void speak(text, ttsInstructions); },
		onLoadError: () => navigate(`/assistants/${assistantId}/conversations`, { replace: true }),
		onResponse: ({ assistantMessageId, reportExport }) => {
			if (!assistantMessageId && reportExport?.reportMessageId) {
				requestAnimationFrame(() => {
					const action = document.getElementById(`report-pdf-${reportExport.reportMessageId}`);
					if (!action) return;
					isAtBottom.current = false;
					action.scrollIntoView({ block: 'nearest' });
				});
			}
		},
		addToast,
	});
	const toolCallsSoFar = useToolCallsSoFar(assistantId, conversationId, isLoading);
	const live = useLiveReply(conversationId, isLoading, startedAt, toolCallsSoFar, { portraitType, poseNames, emotionNames });
	const mcpActions = useMcpActions({ assistantId, messages, onAnswered: (line) => void sendMessage(line, { voiceMode: voice.isListening }), addToast });
	const sources = useSources(assistantId, conversationId, addToast);
	const subagents = useSubagents({ assistantId, conversationId, messages, addToast });

	useEffect(() => {
		setActiveConversationId(conversationId);
		return () => setActiveConversationId(null);
	}, [conversationId, setActiveConversationId]);

	const isTalking = replies.isPlaying || (live !== null && !live.isBeforeText);
	const loopingPose = isTalking ? 'talk' : isLoading ? 'thinking' : null;
	useEffect(() => {
		setLoopingPose(loopingPose);
		return () => setLoopingPose(null);
	}, [loopingPose, setLoopingPose]);

	useLayoutEffect(() => {
		if (isAtBottom.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages, live, mcpActions.isLatestLoaded]);

	const followScroll = ({ currentTarget }) => {
		const { scrollTop, scrollHeight, clientHeight } = currentTarget;
		isAtBottom.current = scrollHeight - scrollTop - clientHeight < AT_BOTTOM_WITHIN_PX;
		if (scrollTop < LOAD_OLDER_WITHIN_PX) void loadOlderMessages(currentTarget);
	};

	const isReady = isLoaded && !isLoading && !mcpActions.isAnswering;
	const send = (text, options) => {
		isAtBottom.current = true;
		setImage(null);
		void sendMessage(text, { ...options, image });
	};

	const { voice, dictation } = useSpeechInput({
		assistantId,
		onSpoken: (words) => { if (isReady) send(words, { voiceMode: true }); },
		onSwitch: replies.pause,
		addToast,
	});
	const sendAnswer = (text) => send(text, { voiceMode: voice.isListening });
	const messageDictation = useDictationField(dictation, (words) => setInput(addWords(input, words)));

	const canSend = isReady && !messageDictation.isActive && (input.trim() !== '' || image !== null);
	const sendInput = () => {
		if (!canSend) return;
		sendAnswer(input);
		setInput('');
	};
	const toggleVoiceMuted = () => {
		if (!voiceMuted) replies.pause();
		setVoiceMuted(!voiceMuted);
	};

	const charts = useMemo(() => messages.flatMap((message) => shownCharts(message.toolCalls)), [messages]);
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

			<div ref={scrollRef} onScroll={followScroll} className="flex-1 overflow-y-auto p-5 space-y-4">
				{isLoadingMore && <div className="text-center text-fg-3 text-xs tracking-[0.1em] py-2">LOADING...</div>}
				<SourcesContext value={sources}>
					{messages.filter((message) => !live || !message.loading).map((message) => (
						<Fragment key={message.id}>
							<ChatMessage msg={asked && message === latest ? withoutQuestions(message) : message} assistantName={assistantName} charts={charts} />
							{unplacedCharts(message.content, message.toolCalls).map((chart, index) => <Chart key={index} chart={chart} />)}
							{message.reportExport && <ReportExportCard content={message.content} reportExport={message.reportExport} assistantId={assistantId} conversationId={conversationId} />}
							<SubagentCards toolCalls={message.toolCalls} subagents={subagents} />
							<McpActionRequests toolCalls={message.toolCalls} mcpActions={mcpActions} disabled={!isReady} />
						</Fragment>
					))}
					{live && <ChatMessage msg={live} assistantName={assistantName} />}
				</SourcesContext>
				{requestedReportExport && !messages.some(({ id }) => id === requestedReportExport.reportMessageId) && (
					<ReportExportCard key={requestedReportExport.id} reportExport={requestedReportExport} assistantId={assistantId} conversationId={conversationId} />
				)}
				{latest?.limitReached && isReady && (
					<button type="button" onClick={() => sendAnswer('Continue from where you stopped.')} className="button-primary text-[0.7rem]">CONTINUE</button>
				)}
				{asked && <QuestionCard key={latest.id} {...asked} dictation={dictation} disabled={!isReady} onAnswer={sendAnswer} />}
			</div>

			<MessageBar
				prompt="USER>"
				image={image}
				onImage={setImage}
				ref={focusAtEnd}
				value={input}
				onChange={setInput}
				canSend={canSend}
				isSending={isLoading}
				onSend={sendInput}
				dictation={messageDictation}
				actions={(
					<>
						<VoiceModeButton voice={voice} />
						{voice.isListening && (
							<IconButton label={voiceMuted ? 'Unmute voice replies' : 'Mute voice replies'} onClick={toggleVoiceMuted}>
								{voiceMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
							</IconButton>
						)}
					</>
				)}
				disabled={isLoading}
				placeholder={isLoading ? `${assistantName} is processing...` : 'Type something...'}
				className="px-5"
			/>
		</>
	);
}

/** One conversation with an assistant. Each starts from scratch, so nothing of the previous one is left when switching. */
export default function ChatPage() {
	const { id } = useParams();
	return <Conversation key={id} conversationId={Number(id)} />;
}
