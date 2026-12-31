import { skipToken } from '@reduxjs/toolkit/query/react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { Brain, Volume2, VolumeX } from 'lucide-react';
import { SourcesContext } from '../contexts/sources.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { shownCharts, unplacedCharts } from '../utils/charts.ts';
import { focusAtEnd } from '../utils/focusAtEnd.ts';
import { addWords, stripForSpeech } from '../utils/parsers.ts';
import { askedQuestions, withoutQuestions } from '../utils/questions.ts';
import { playRecording, synthesizeSpeech } from '../utils/speech.ts';
import { useConversationChat } from '../hooks/useConversationChat.ts';
import { useDictationField } from '../hooks/useDictation.ts';
import useDraft from '../hooks/useDraft.ts';
import useLiveReply from '../hooks/useLiveReply.ts';
import useMcpActions from '../hooks/useMcpActions.ts';
import { useSpeechInput } from '../hooks/useSpeechInput.ts';
import ChatMessage from '../components/chat/ChatMessage.tsx';
import ConversationTitle from '../components/chat/ConversationTitle.tsx';
import MessageBar from '../components/chat/MessageBar.tsx';
import QuestionCard from '../components/chat/QuestionCard.tsx';
import ReportExportCard from '../components/chat/ReportExportCard.tsx';
import { VoiceModeButton } from '../components/chat/SpeechButtons.tsx';
import SubagentCards from '../components/chat/SubagentCards.tsx';
import IconButton from '../components/common/IconButton.tsx';
import Chart from '../components/common/charts/Chart.tsx';
import McpActionRequests from '../components/mcp/McpActionRequests.tsx';
import Header from '../components/Header.tsx';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { AssistantMenuItem } from '../utils/assistantMenu.tsx';
import type { ToolCall } from '../types/chat.ts';
import type { PageStatus } from '../utils/pageStatus.ts';
import { failureReason } from '../utils/failureReason.ts';
import { NO_EXPRESSIONS, useExpressionsQuery } from '../store/expressions.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { useToolCallsSoFarQuery } from '../store/messages.ts';
import { conversationClosed, conversationOpened, emotionShown, loopingPoseChanged, poseStruck } from '../store/portrait.ts';
import { toastShown } from '../store/toasts.ts';

const LOAD_OLDER_WITHIN_PX = 100;
const AT_BOTTOM_WITHIN_PX = 40;
const TOOL_CALLS_INTERVAL_MS = 2000;
const NO_CALLS: ToolCall[] = [];

const STATUSES: Record<'error' | 'thinking' | 'ready', PageStatus> = {
	error: { label: 'ERROR', color: 'text-danger', dot: '●', blink: false },
	thinking: { label: 'THINKING', color: 'text-accent-3', dot: '●', blink: true },
	ready: { label: 'READY', color: 'text-success', dot: '●', blink: false },
};

function menuItemsFor(assistantId: number, conversationId: number) {
	const items = getAssistantMenuItems(assistantId);
	const memory: AssistantMenuItem = { label: 'Memory', to: `/assistants/${assistantId}/conversations/${conversationId}/memory`, icon: Brain };
	return [...items.slice(0, -1), memory, ...items.slice(-1)];
}

/** Plays one voice reply at a time, and none once the chat closes. */
function useReplyPlayer() {
	const player = useRef<HTMLAudioElement>(null);
	const [isPlaying, setIsPlaying] = useState(false);

	useEffect(() => () => player.current?.pause(), []);

	const play = async (audio: Blob) => {
		player.current?.pause();
		const started = await playRecording(audio);
		player.current = started;
		setIsPlaying(true);
		// A recording that reaches its end pauses as well.
		started.addEventListener('pause', () => { if (player.current === started) setIsPlaying(false); }, { once: true });
	};

	return { isPlaying, play, pause: () => player.current?.pause() };
}

function Conversation({ conversationId }: { conversationId: number }) {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { assistantId, assistantName, conversations, renameConversation } = useOutletContext<AssistantContext>();
	const { data: { portrait_type: portraitType, poses, emotions } = NO_EXPRESSIONS } = useExpressionsQuery(assistantId);
	const conversation = useMemo(() => ({ assistantId, conversationId }), [assistantId, conversationId]);
	const poseNames = useMemo(() => poses.map(({ name }) => name), [poses]);
	const emotionNames = useMemo(() => emotions.map(({ name }) => name), [emotions]);
	const [input, setInput] = useDraft(`chatDraft:${assistantId}:${conversationId}`);
	const [image, setImage] = useState<string | null>(null);
	const [voiceMuted, setVoiceMuted] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const isAtBottom = useRef(true);
	const replies = useReplyPlayer();
	const title = conversations.find(({ id }) => id === conversationId)?.title ?? '';

	const speak = async (reply: string, ttsInstructions: string | null) => {
		const text = stripForSpeech(reply);
		if (!text) return;
		try {
			await replies.play(await synthesizeSpeech(assistantId, text, ttsInstructions));
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Failed to play voice response'), 'error'));
		}
	};

	const { messages, requestedReportExport, isLoaded, isLoading, startedAt, hasError, isLoadingMore, sendMessage, loadOlderMessages } = useConversationChat({
		assistantId,
		conversationId,
		portraitType,
		poseNames,
		emotionNames,
		onPose: (name) => dispatch(poseStruck(name)),
		onEmotion: (emotion) => dispatch(emotionShown(emotion)),
		onReply: (text, { voiceMode, ttsInstructions }) => { if (voiceMode && !voiceMuted) void speak(text, ttsInstructions); },
		onLoadError: () => void navigate(`/assistants/${assistantId}/conversations`, { replace: true }),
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
	});
	const { currentData: toolCallsSoFar = NO_CALLS } = useToolCallsSoFarQuery(isLoading ? conversation : skipToken, { pollingInterval: TOOL_CALLS_INTERVAL_MS });
	const live = useLiveReply(conversationId, isLoading, startedAt, toolCallsSoFar, { portraitType, poseNames, emotionNames });
	const mcpActions = useMcpActions({ assistantId, messages, onAnswered: (line) => void sendMessage(line, { voiceMode: voice.isListening }) });

	useEffect(() => {
		dispatch(conversationOpened(conversationId));
		return () => { dispatch(conversationClosed()); };
	}, [conversationId, dispatch]);

	const isTalking = replies.isPlaying || (live !== null && !live.isBeforeText);
	const loopingPose = isTalking ? 'talk' : isLoading ? 'thinking' : null;
	useEffect(() => {
		dispatch(loopingPoseChanged(loopingPose));
	}, [loopingPose, dispatch]);

	useLayoutEffect(() => {
		if (isAtBottom.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages, live, mcpActions.isLatestLoaded]);

	const followScroll = ({ currentTarget }: UIEvent<HTMLDivElement>) => {
		const { scrollTop, scrollHeight, clientHeight } = currentTarget;
		isAtBottom.current = scrollHeight - scrollTop - clientHeight < AT_BOTTOM_WITHIN_PX;
		if (scrollTop < LOAD_OLDER_WITHIN_PX) void loadOlderMessages(currentTarget);
	};

	const isReady = isLoaded && !isLoading && !mcpActions.isAnswering;
	const send = (text: string, options: { voiceMode: boolean }) => {
		isAtBottom.current = true;
		setImage(null);
		void sendMessage(text, { ...options, image });
	};

	const { voice, dictation } = useSpeechInput({
		assistantId,
		onSpoken: (words) => { if (isReady) send(words, { voiceMode: true }); },
		onSwitch: replies.pause,
	});
	const sendAnswer = (text: string) => send(text, { voiceMode: voice.isListening });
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
				onBack={() => void navigate(`/assistants/${assistantId}/conversations`)}
				status={STATUSES[status]}
				counter={`MESSAGES: ${messages.filter((message) => message.role !== 'system').length}`}
				menuItems={menuItemsFor(assistantId, conversationId)}
			>
				<ConversationTitle title={title} onRename={(newTitle) => void renameConversation(conversationId, newTitle)} />
			</Header>

			<div ref={scrollRef} onScroll={followScroll} className="flex-1 overflow-y-auto p-5 space-y-4">
				{isLoadingMore && <div className="text-center text-fg-3 text-xs tracking-[0.1em] py-2">LOADING...</div>}
				<SourcesContext value={conversation}>
					{messages.filter((message) => !live || !message.loading).map((message) => (
						<Fragment key={message.id}>
							<ChatMessage msg={asked && message === latest ? withoutQuestions(message) : message} assistantName={assistantName} charts={charts} />
							{unplacedCharts(message.content, message.toolCalls).map((chart, index) => <Chart key={index} chart={chart} />)}
							{message.reportExport && <ReportExportCard content={message.content} reportExport={message.reportExport} conversation={conversation} />}
							<SubagentCards toolCalls={message.toolCalls} conversation={conversation} />
							<McpActionRequests toolCalls={message.toolCalls} mcpActions={mcpActions} disabled={!isReady} />
						</Fragment>
					))}
					{live && <ChatMessage msg={live} assistantName={assistantName} />}
				</SourcesContext>
				{requestedReportExport && !messages.some(({ id }) => id === requestedReportExport.reportMessageId) && (
					<ReportExportCard key={requestedReportExport.id} reportExport={requestedReportExport} conversation={conversation} />
				)}
				{latest?.limitReached && isReady && (
					<button type="button" onClick={() => sendAnswer('Continue from where you stopped.')} className="button-primary text-[0.7rem]">CONTINUE</button>
				)}
				{asked && latest && <QuestionCard key={latest.id} {...asked} dictation={dictation} disabled={!isReady} onAnswer={sendAnswer} />}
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
