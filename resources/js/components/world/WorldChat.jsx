import { Fragment, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Gift, Mic, MicOff } from 'lucide-react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { speaks } from '../../utils/assistantBody.js';
import { stripForSpeech } from '../../utils/parsers.js';
import { synthesizeSpeech } from '../../utils/speech.js';
import { useConversationChat } from '../../hooks/useConversationChat.js';
import useDraft from '../../hooks/useDraft.js';
import useMcpActions from '../../hooks/useMcpActions.js';
import useServerData from '../../hooks/useServerData.js';
import { useTheme } from '../../hooks/useTheme.js';
import { useVoiceMode } from '../../hooks/useVoiceMode.js';
import { useKeyShortcuts } from '../../hooks/world/useWorldKeys.js';
import ChatMessage from '../chat/ChatMessage.jsx';
import { AttachImageButton, AttachedImage } from '../chat/ImageAttachment.jsx';
import McpActionRequests from '../mcp/McpActionRequests.jsx';
import GivePanel from './inventory/GivePanel.jsx';
import GoodsStrip from './inventory/GoodsStrip.jsx';
import { askForLine } from './inventory/inventoryChanges.js';
import { joinLines } from './residents/activityLines.js';
import { speakingSeconds } from './residents/residentMotion.js';

/** Dresses the app in the world's theme while the chat is open. */
function useWorldTheme(worldTheme) {
	const { theme, setTheme } = useTheme();
	const readTheme = useEffectEvent(() => theme);

	useEffect(() => {
		const previousTheme = readTheme();
		if (!worldTheme || worldTheme === previousTheme) return undefined;
		setTheme(worldTheme);
		return () => setTheme(previousTheme);
	}, [worldTheme, setTheme]);
}

/** What the resident has for sale, and a function that asks the server again. */
function useGoods({ worldId, sessionId, resident, addToast }) {
	const load = useCallback(async () => readJson(await api.get(route('worlds.sessions.residents.goods.index', { world: worldId, session: sessionId, resident: resident.id }))), [worldId, sessionId, resident.id]);
	const { data: goods, reload } = useServerData(load, { initial: [], failure: `Unable to see what ${resident.assistant.name} sells`, addToast });

	return [goods, reload];
}

/**
 * The conversation with the resident this session talks to, opened when the
 * chat opens. Leaving the chat withdraws what the resident asked for or
 * offered and got no answer to.
 */
function useWorldConversation({ worldId, sessionId, residentId, onError, addToast }) {
	const [conversationId, setConversationId] = useState(null);
	const reportError = useEffectEvent((error) => onError(error));

	useEffect(() => {
		let cancelled = false;
		const start = async () => {
			try {
				const { id } = await readJson(await api.post(route('worlds.sessions.residents.chat.store', { world: worldId, session: sessionId, resident: residentId })));
				if (!cancelled) setConversationId(id);
			} catch (error) {
				if (!cancelled) reportError(error);
			}
		};
		void start();
		return () => {
			cancelled = true;
		};
	}, [worldId, sessionId, residentId]);

	useEffect(() => {
		if (!conversationId) return undefined;
		const withdraw = async (endpoint, what) => {
			try {
				await readJson(await api.post(route(`worlds.sessions.conversations.${endpoint}`, { world: worldId, session: sessionId, conversation: conversationId })));
			} catch {
				addToast(`Unable to withdraw the unanswered ${what}`, 'error');
			}
		};
		return () => {
			void withdraw('handover-requests.cancel', 'request');
			void withdraw('quest-offers.withdraw', 'offer');
		};
	}, [worldId, sessionId, conversationId, addToast]);

	return conversationId;
}

function voiceStatus({ voice, isLoading, isResidentSpeaking }) {
	if (!voice.isListening) return null;
	if (voice.isSpeaking) return 'HEARING YOU';
	if (voice.isTranscribing || isLoading) return 'PROCESSING';
	return isResidentSpeaking ? 'SPEAKING' : 'LISTENING';
}

/**
 * The chat with the resident the user talks to. `chat` is what
 * useResidentChat returns; `onPlayVoice(residentId, audio)` plays a reply and
 * resolves to how many seconds it lasts.
 */
export default function WorldChat({ world, sessionId, live, chat, inventory, onInventory, onLearnedFacts, onAction, onPlayVoice, addToast }) {
	const { resident, openingLine, questOffer, actionSender: actionSenderRef, close } = chat;
	const { assistant } = resident;
	const [input, setInput] = useDraft(`worldChatDraft:${sessionId}:${resident.id}`);
	const [image, setImage] = useState(null);
	const [queuedLines, setQueuedLines] = useState([]);
	const [queuedOpeningKey, setQueuedOpeningKey] = useState(null);
	const [isResidentSpeaking, setIsResidentSpeaking] = useState(false);
	const [isGiveOpen, setIsGiveOpen] = useState(false);
	const [isGiving, setIsGiving] = useState(false);
	const scrollRef = useRef(null);
	const inputRef = useRef(null);
	const speakingTimer = useRef(null);
	const [goods, refreshGoods] = useGoods({ worldId: world.id, sessionId, resident, addToast });
	useWorldTheme(world.settings?.theme);

	const closeAfter = (message) => {
		addToast(message, 'error');
		close();
	};
	const conversationId = useWorldConversation({
		worldId: world.id,
		sessionId,
		residentId: resident.id,
		onError: (error) => closeAfter(error.message || 'Unable to start a conversation'),
		addToast,
	});

	const residentCommands = () => live.residentCommands.current.get(resident.id);
	const speak = async (text, ttsInstructions) => {
		try {
			const seconds = await onPlayVoice(resident.id, await synthesizeSpeech(assistant.id, text, ttsInstructions));
			clearTimeout(speakingTimer.current);
			setIsResidentSpeaking(true);
			speakingTimer.current = setTimeout(() => setIsResidentSpeaking(false), seconds * 1000);
		} catch (error) {
			addToast(error.message || 'Failed to play voice response', 'error');
		}
	};
	useEffect(() => () => clearTimeout(speakingTimer.current), []);

	const { messages, isLoaded, isLoading, sendMessage } = useConversationChat({
		assistantId: assistant.id,
		conversationId,
		sendUrl: route('worlds.sessions.residents.chat.messages.store', { world: world.id, session: sessionId, resident: resident.id }),
		getContext: () => ({ regionId: world.regionId, ...live.describeFor(resident.id) }),
		portraitType: 'avatar3d',
		poseNames: (assistant.poses ?? []).map((pose) => pose.name),
		onPose: (name) => void residentCommands()?.react(name),
		onReply: (reply, { voiceMode, ttsInstructions }) => {
			const text = stripForSpeech(reply);
			if (voiceMode && text && speaks(assistant.body)) void speak(text, ttsInstructions);
			else residentCommands()?.talk(speakingSeconds(text));
		},
		onAction,
		onResponse: (data) => {
			onInventory(data.inventory);
			onLearnedFacts(data.learnedFacts);
			if (data.handoverRequest) chat.setHandoverRequest(data.handoverRequest);
			if (data.questOffer) chat.setQuestOffer(data.questOffer);
			if (goods.length > 0 || data.changes?.items?.length) refreshGoods();
		},
		onLoadError: () => closeAfter('Unable to load this conversation'),
		addToast,
	});
	// What the user does in the world is said in the chat as well, once the reply before it has arrived.
	const queueLine = useCallback((line) => setQueuedLines((current) => [...current, line]), []);
	const mcpActions = useMcpActions({ assistantId: assistant.id, messages, onAnswered: queueLine, addToast });
	const isReady = isLoaded && !isLoading && !mcpActions.isAnswering;
	const canSend = isReady && (input.trim() !== '' || image !== null);

	useEffect(() => {
		scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages, mcpActions.isLatestLoaded]);

	const voice = useVoiceMode({ assistantId: assistant.id, onWords: (words) => void sendMessage(words, { voiceMode: true }), addToast });

	if (openingLine && openingLine.key !== queuedOpeningKey) {
		setQueuedOpeningKey(openingLine.key);
		queueLine(openingLine.text);
	}
	const sentLineCount = useRef(0);
	const sendLines = useEffectEvent((lines) => void sendMessage(joinLines(lines), { voiceMode: voice.isListening }));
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

	const give = async ({ credits, items }) => {
		setIsGiving(true);
		try {
			const body = await readJson(await api.post(route('worlds.sessions.handovers.store', { world: world.id, session: sessionId }), { residentId: resident.id, credits, items }));
			onInventory(body.inventory);
			setIsGiveOpen(false);
			queueLine(body.line);
		} catch (error) {
			addToast(error.message || 'Unable to hand that over', 'error');
		} finally {
			setIsGiving(false);
		}
	};

	useKeyShortcuts({
		confirm: () => inputRef.current.focus(),
		speak: () => void voice.toggle(),
	});

	const handleSubmit = (event) => {
		event.preventDefault();
		if (!canSend) return;
		void sendMessage(input, { image });
		setInput('');
		setImage(null);
		inputRef.current.blur();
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
					<button type="button" onClick={() => setIsGiveOpen((open) => !open)} title={`Give ${assistant.name} credits or items`} aria-pressed={isGiveOpen} className={`cursor-pointer transition-colors ${isGiveOpen ? 'text-accent' : 'text-fg-3 hover:text-fg-1'}`}>
						<Gift size={16} />
					</button>
					<button type="button" onClick={() => void voice.toggle()} title={voice.isListening ? 'Turn voice mode off (V)' : 'Turn voice mode on (V)'} className={`cursor-pointer ${voice.isListening ? 'text-accent' : 'text-fg-3 hover:text-fg-1'}`}>
						{voice.isListening ? <Mic size={16} /> : <MicOff size={16} />}
					</button>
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
			{image && <AttachedImage image={image} onRemove={() => setImage(null)} className="px-3" />}
			<form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-line-1 p-3">
				<AttachImageButton onAttach={setImage} disabled={!isReady} />
				<input
					ref={inputRef}
					value={input}
					onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.blur(); }}
					onChange={(event) => setInput(event.target.value)}
					placeholder="Enter to type, Esc to keep walking"
					disabled={!isReady}
					className="min-w-0 flex-1 bg-bg-1 px-3 py-2 text-sm text-fg-1 outline-none"
				/>
				<button disabled={!canSend} className="button-primary text-[0.7rem]">{isLoading ? '...' : 'SEND'}</button>
			</form>
		</div>
	);
}
