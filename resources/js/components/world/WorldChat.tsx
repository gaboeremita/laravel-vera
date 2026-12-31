import { Fragment, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import { speaks } from '../../utils/assistantBody.ts';
import { addWords, stripForSpeech } from '../../utils/parsers.ts';
import { synthesizeSpeech } from '../../utils/speech.ts';
import { useConversationChat } from '../../hooks/useConversationChat.ts';
import { useDictationField } from '../../hooks/useDictation.ts';
import useDraft from '../../hooks/useDraft.ts';
import useMcpActions from '../../hooks/useMcpActions.ts';
import { useSpeechInput } from '../../hooks/useSpeechInput.ts';
import { useKeyShortcuts } from '../../hooks/world/useWorldKeys.ts';
import ChatMessage from '../chat/ChatMessage.tsx';
import MessageBar from '../chat/MessageBar.tsx';
import { VoiceModeButton } from '../chat/SpeechButtons.tsx';
import IconButton from '../common/IconButton.tsx';
import McpActionRequests from '../mcp/McpActionRequests.tsx';
import GivePanel from './inventory/GivePanel.tsx';
import GoodsStrip from './inventory/GoodsStrip.tsx';
import { askForLine } from '../../utils/world/inventoryChanges.ts';
import { joinLines } from './residents/activityLines.ts';
import { speakingSeconds } from './residents/residentMotion.ts';
import { failureReason } from '../../utils/failureReason.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { changeTheme } from '../../store/theme.ts';
import { toastShown } from '../../store/toasts.ts';
import { exchangesApi, inventoryReceived, useGoodsQuery, useHandOverMutation } from '../../store/world/inventory.ts';
import type { GivenGoods, Good } from '../../store/world/inventory.ts';
import { factsLearned } from '../../store/world/knownFacts.ts';
import { usePlayerConversationIdQuery } from '../../store/world/residentConversations.ts';
import { questRunsApi } from '../../store/world/sessionQuests.ts';
import type { ResidentOfSession, SessionIds } from '../../store/world/sessions.ts';
import type { LiveWorld } from '../../hooks/world/useLiveWorld.ts';
import type { ResidentChat } from '../../hooks/world/useResidentChat.ts';
import type { VoiceMode } from '../../hooks/useVoiceMode.ts';
import type { QuestOffer } from '../../types/quests.ts';
import type { CurrentWorld, HandoverRequest, Inventory, InventoryChanges, KnownFact, Resident, ResidentAction } from '../../types/world.ts';
import type { ChatReply } from '../../utils/chatMessages.ts';

const NO_GOODS: Good[] = [];

/** A resident's answer, with what it changed for the player and what the resident puts to them. */
interface ResidentReply extends ChatReply {
	inventory?: Inventory;
	changes?: InventoryChanges;
	learnedFacts?: KnownFact[];
	handoverRequest?: HandoverRequest;
	questOffer?: QuestOffer;
}

/** Dresses the app in the world's theme while the chat is open. */
function useWorldTheme(worldTheme: string | undefined) {
	const dispatch = useAppDispatch();
	const theme = useAppSelector((state) => state.theme.name);
	const readTheme = useEffectEvent(() => theme);

	useEffect(() => {
		const previousTheme = readTheme();
		if (!worldTheme || worldTheme === previousTheme) return undefined;
		dispatch(changeTheme(worldTheme));
		return () => dispatch(changeTheme(previousTheme));
	}, [worldTheme, dispatch]);
}

interface WorldConversationOptions extends ResidentOfSession {
	onError: () => void;
}

/**
 * The conversation with the resident this session talks to, opened when the
 * chat opens. Leaving the chat withdraws what the resident asked for or
 * offered and got no answer to.
 */
function useWorldConversation({ worldId, sessionId, residentId, onError }: WorldConversationOptions) {
	const dispatch = useAppDispatch();
	const { currentData: conversationId = null, isError } = usePlayerConversationIdQuery({ worldId, sessionId, residentId });
	const reportError = useEffectEvent(onError);

	useEffect(() => {
		if (isError) reportError();
	}, [isError]);

	useEffect(() => {
		if (!conversationId) return undefined;
		return () => {
			void dispatch(exchangesApi.endpoints.withdrawHandoverRequests.initiate({ worldId, sessionId, conversationId }, { track: false }));
			void dispatch(questRunsApi.endpoints.withdrawQuestOffers.initiate({ worldId, sessionId, conversationId }, { track: false }));
		};
	}, [worldId, sessionId, conversationId, dispatch]);

	return conversationId;
}

interface VoiceStatusOptions {
	voice: VoiceMode;
	isLoading: boolean;
	isResidentSpeaking: boolean;
}

function voiceStatus({ voice, isLoading, isResidentSpeaking }: VoiceStatusOptions) {
	if (!voice.isListening) return null;
	if (voice.isSpeaking) return 'HEARING YOU';
	if (voice.isTranscribing || isLoading) return 'PROCESSING';
	return isResidentSpeaking ? 'SPEAKING' : 'LISTENING';
}

interface WorldChatProps {
	world: CurrentWorld;
	sessionId: number;
	resident: Resident;
	live: LiveWorld;
	chat: ResidentChat;
	inventory: Inventory | null;
	onAction: (action: ResidentAction, text: string) => void;
	onPlayVoice: (residentId: number, audio: Blob) => Promise<number>;
}

/**
 * The chat with the resident the user talks to. `chat` is what
 * useResidentChat returns; `onPlayVoice(residentId, audio)` plays a reply and
 * resolves to how many seconds it lasts.
 */
export default function WorldChat({ world, sessionId, resident, live, chat, inventory, onAction, onPlayVoice }: WorldChatProps) {
	const dispatch = useAppDispatch();
	const { openingLine, questOffer, actionSender: actionSenderRef, close } = chat;
	const { assistant } = resident;
	const [input, setInput] = useDraft(`worldChatDraft:${sessionId}:${resident.id}`);
	const [image, setImage] = useState<string | null>(null);
	const [queuedLines, setQueuedLines] = useState<string[]>([]);
	const [queuedOpeningKey, setQueuedOpeningKey] = useState<number | null>(null);
	const [isResidentSpeaking, setIsResidentSpeaking] = useState(false);
	const [isGiveOpen, setIsGiveOpen] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const speakingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const ids: SessionIds = { worldId: world.id, sessionId };
	const { currentData: goods = NO_GOODS, refetch: refreshGoods } = useGoodsQuery({ ...ids, residentId: resident.id, residentName: assistant.name });
	const [handOver, { isLoading: isGiving }] = useHandOverMutation();
	useWorldTheme(world.settings?.theme);

	const conversationId = useWorldConversation({ ...ids, residentId: resident.id, onError: close });

	const residentCommands = () => live.residentCommands.current.get(resident.id);
	const speak = async (text: string, ttsInstructions: string | null) => {
		try {
			const seconds = await onPlayVoice(resident.id, await synthesizeSpeech(assistant.id, text, ttsInstructions));
			clearTimeout(speakingTimer.current);
			setIsResidentSpeaking(true);
			speakingTimer.current = setTimeout(() => setIsResidentSpeaking(false), seconds * 1000);
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Failed to play voice response'), 'error'));
		}
	};
	useEffect(() => () => clearTimeout(speakingTimer.current), []);

	const poseNames = useMemo(() => (assistant.poses ?? []).map((pose) => pose.name), [assistant.poses]);
	const { messages, isLoaded, isLoading, sendMessage } = useConversationChat<ResidentReply>({
		assistantId: assistant.id,
		conversationId,
		resident: { ...ids, residentId: resident.id },
		getContext: () => ({ regionId: world.regionId, ...live.describeFor(resident.id) }),
		portraitType: 'avatar3d',
		poseNames,
		onPose: (name) => void residentCommands()?.react(name),
		onReply: (reply, { voiceMode, ttsInstructions }) => {
			const text = stripForSpeech(reply);
			if (voiceMode && text && speaks(assistant.body)) void speak(text, ttsInstructions);
			else residentCommands()?.talk(speakingSeconds(text));
		},
		onAction,
		onResponse: (data) => {
			dispatch(inventoryReceived(ids, data.inventory));
			dispatch(factsLearned(ids, data.learnedFacts));
			if (data.handoverRequest) chat.setHandoverRequest(data.handoverRequest);
			if (data.questOffer) chat.setQuestOffer(data.questOffer);
			if (goods.length > 0 || data.changes?.items.length) void refreshGoods();
		},
		onLoadError: () => {
			dispatch(toastShown('Unable to load this conversation'));
			close();
		},
	});
	// What the user does in the world is said in the chat as well, once the reply before it has arrived.
	const queueLine = useCallback((line: string) => setQueuedLines((current) => [...current, line]), []);
	const mcpActions = useMcpActions({ assistantId: assistant.id, messages, onAnswered: queueLine });
	const isReady = isLoaded && !isLoading && !mcpActions.isAnswering;

	useEffect(() => {
		if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages, mcpActions.isLatestLoaded]);

	const { voice, dictation } = useSpeechInput({
		assistantId: assistant.id,
		onSpoken: (words) => void sendMessage(words, { voiceMode: true }),
	});
	const messageDictation = useDictationField(dictation, (words) => setInput(addWords(input, words)));
	const canSend = isReady && !messageDictation.isActive && (input.trim() !== '' || image !== null);

	if (openingLine && openingLine.key !== queuedOpeningKey) {
		setQueuedOpeningKey(openingLine.key);
		queueLine(openingLine.text);
	}
	const sentLineCount = useRef(0);
	const sendLines = useEffectEvent((lines: string[]) => void sendMessage(joinLines(lines), { voiceMode: voice.isListening }));
	useEffect(() => {
		const unsent = queuedLines.slice(sentLineCount.current);
		if (unsent.length === 0 || !isReady) return;
		sentLineCount.current = queuedLines.length;
		sendLines(unsent);
	}, [queuedLines, isReady]);
	useEffect(() => {
		actionSenderRef.current = queueLine;
		return () => {
			actionSenderRef.current = null;
		};
	}, [actionSenderRef, queueLine]);

	const give = async (given: GivenGoods) => {
		const { data: handedOver } = await handOver({ ...ids, residentId: resident.id, ...given });
		if (!handedOver) return;
		setIsGiveOpen(false);
		queueLine(handedOver.line);
	};

	useKeyShortcuts({
		confirm: () => inputRef.current?.focus(),
		speak: () => void voice.toggle(),
		dictate: messageDictation.toggle,
	});

	const sendInput = () => {
		if (!canSend) return;
		void sendMessage(input, { image });
		setInput('');
		setImage(null);
		inputRef.current?.blur();
	};

	const status = voiceStatus({ voice, isLoading, isResidentSpeaking });

	return (
		<div className="flex h-full flex-col border border-line-1 bg-bg-0/90 backdrop-blur-sm">
			<header className="flex items-center justify-between gap-3 border-b border-line-1 px-4 py-3">
				<div className="min-w-0">
					<p className="text-fg-3 text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">TALKING WITH</p>
					<p className="flex items-center gap-2 text-accent text-sm tracking-[calc(var(--hud-label-tracking)*0.3125)]"><span className="h-2 w-2 shrink-0 rounded-full bg-accent" />{assistant.name}</p>
				</div>
				<div className="flex items-center gap-3">
					{status && <span className="text-accent text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">{status}</span>}
					<IconButton label={`Give ${assistant.name} credits or items`} color={isGiveOpen ? 'on' : 'plain'} aria-pressed={isGiveOpen} tooltipSide="bottom" onClick={() => setIsGiveOpen((open) => !open)}>
						<Gift size={16} />
					</IconButton>
					<VoiceModeButton voice={voice} shortcut="V" tooltipSide="bottom" />
					<button type="button" onClick={close} className="text-fg-3 text-xs hover:text-fg-1 cursor-pointer">END (ESC)</button>
				</div>
			</header>
			<GoodsStrip goods={goods} onPick={(item) => queueLine(askForLine(item))} />
			<div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar">
				{messages.map((message) => (
					<Fragment key={message.id}>
						<ChatMessage msg={message} assistantName={assistant.name} />
						<McpActionRequests toolCalls={message.toolCalls} mcpActions={mcpActions} disabled={!isReady} />
					</Fragment>
				))}
				{questOffer && (
					<button type="button" onClick={chat.openQuestOffer} className="hud-enter-rise flex w-full items-center gap-3 border border-accent/50 bg-accent/10 px-3 py-2 text-left cursor-pointer transition-colors hover:bg-accent/20">
						<span className="h-2 w-2 shrink-0 rotate-45 border border-accent hud-glow-sm" />
						<span className="min-w-0 flex-1">
							<span className="block text-accent text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)]">A QUEST</span>
							<span className="block truncate text-fg-1 text-sm">{questOffer.questTitle}</span>
						</span>
					</button>
				)}
			</div>
			{isGiveOpen && <GivePanel inventory={inventory} recipientName={assistant.name} isGiving={isGiving} onGive={give} onClose={() => setIsGiveOpen(false)} />}
			<MessageBar
				image={image}
				onImage={setImage}
				canAttach={isReady}
				ref={inputRef}
				value={input}
				onChange={setInput}
				onEscape={(event) => event.currentTarget.blur()}
				canSend={canSend}
				onSend={sendInput}
				isSending={isLoading}
				dictation={messageDictation}
				dictationShortcut="B"
				disabled={!isReady}
				placeholder="Enter to type, Esc to keep walking"
				className="px-3"
			/>
		</div>
	);
}
