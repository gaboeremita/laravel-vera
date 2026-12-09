import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Gift, Mic, MicOff } from 'lucide-react';
import { route } from 'ziggy-js';
import { api } from '../../utils/api.js';
import { useEmotions } from '../../hooks/useEmotions.js';
import { useConversationChat } from '../../hooks/useConversationChat.js';
import { useVoiceMode } from '../../hooks/useVoiceMode.js';
import { spokenWords, stripForSpeech } from '../../utils/parsers.js';
import { isTypingTarget } from './navigation/keyboardFocus.js';
import { joinLines } from './residents/activityLines.js';
import { useTheme } from '../../hooks/useTheme.js';
import ChatMessage from '../chat/ChatMessage.jsx';
import GivePanel from './inventory/GivePanel.jsx';
import GoodsStrip from './inventory/GoodsStrip.jsx';
import { askForLine } from './inventory/inventoryChanges.js';
import { speaks } from '../../utils/assistantBody.js';

export default function WorldChat({ world, resident, onClose, addToast, onPoseTrigger, worldSessionId, getPositions, getResidentPosture, getResidentState, getUserState, getOccupiedSpots, getStackedSpots, onVoiceAudio, onSilentReply, onAction, actionSender: actionSenderRef, inventory, onInventory, onLearnedFacts, onHandoverRequest, questOffer = null, onQuestOffer, onOpenQuestOffer, openingLine = null }) {
	const [conversationId, setConversationId] = useState(null);
	const draftKey = `worldChatDraft:${worldSessionId ?? world.id}:${resident.id}`;
	const [input, setInput] = useState(() => localStorage.getItem(draftKey) || '');
	const [pendingImage, setPendingImage] = useState(null);
	const fileInputRef = useRef(null);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const [isResidentSpeaking, setIsResidentSpeaking] = useState(false);
	const scrollRef = useRef(null);
	const inputRef = useRef(null);
	const speakingTimeoutRef = useRef(null);
	const queuedLines = useRef([]);
	const [queueVersion, setQueueVersion] = useState(0);
	const { portraitType, fetchEmotions } = useEmotions();
	const poseNames = [...new Set((resident.assistant.poses ?? []).map((pose) => pose.name))];
	const { theme, setTheme } = useTheme();
	const [isGiveOpen, setIsGiveOpen] = useState(false);
	const [isGiving, setIsGiving] = useState(false);
	const [goods, setGoods] = useState([]);
	const [goodsVersion, setGoodsVersion] = useState(0);
	const conversationIdRef = useRef(null);
	const sentOpeningKeyRef = useRef(null);
	const queueLine = (line) => {
		queuedLines.current.push(line);
		setQueueVersion((version) => version + 1);
	};

	useEffect(() => {
		conversationIdRef.current = conversationId;
	}, [conversationId]);

	const worldId = world.id;
	useEffect(() => () => {
		if (!worldSessionId || !conversationIdRef.current) return;
		void api.post(route('worlds.sessions.conversations.handover-requests.cancel', { world: worldId, session: worldSessionId, conversation: conversationIdRef.current }))
			.then((response) => { if (!response.ok) throw new Error(); })
			.catch(() => addToast('Unable to withdraw the unanswered request', 'error'));
		void api.post(route('worlds.sessions.conversations.quest-offers.withdraw', { world: worldId, session: worldSessionId, conversation: conversationIdRef.current }))
			.then((response) => { if (!response.ok) throw new Error(); })
			.catch(() => addToast('Unable to withdraw the unanswered offer', 'error'));
	}, [worldId, worldSessionId, addToast]);

	useEffect(() => {
		if (!worldSessionId) return undefined;
		let active = true;
		const loadGoods = async () => {
			try {
				const response = await api.get(route('worlds.sessions.residents.goods.index', { world: world.id, session: worldSessionId, resident: resident.id }));
				if (!response.ok) throw new Error();
				const loaded = await response.json();
				if (active) setGoods(loaded);
			} catch {
				if (active) addToast(`Unable to see what ${resident.assistant.name} sells`, 'error');
			}
		};
		void loadGoods();
		return () => { active = false; };
	}, [world.id, worldSessionId, resident.id, resident.assistant.name, goodsVersion, addToast]);

	const give = async ({ credits, items }) => {
		setIsGiving(true);
		try {
			const response = await api.post(route('worlds.sessions.handovers.store', { world: world.id, session: worldSessionId }), { residentId: resident.id, credits, items });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			onInventory?.(body.inventory);
			setIsGiveOpen(false);
			queueLine(body.line);
		} catch (error) {
			addToast(error.message || 'Unable to hand that over', 'error');
		} finally {
			setIsGiving(false);
		}
	};

	const readTheme = useEffectEvent(() => theme);

	useEffect(() => {
		const worldTheme = world.settings?.theme;
		const previousTheme = readTheme();
		if (!worldTheme || worldTheme === previousTheme) return;
		setTheme(worldTheme);
		return () => setTheme(previousTheme);
	}, [world.settings?.theme, setTheme]);

	const fetchResidentEmotions = useEffectEvent((assistantId) => fetchEmotions(assistantId));
	const createConversation = useEffectEvent((assistantId) => api.post(route('conversations.store', { assistant: assistantId }), { worldId: world.id, regionId: world.regionId, worldSessionId }));
	const closeAfterError = useEffectEvent((error) => {
		addToast(error.message || 'Unable to start a conversation', 'error');
		onClose();
	});

	useEffect(() => {
		let active = true;

		const resolveConversation = async () => {
			try {
				fetchResidentEmotions(resident.assistant.id);

				const existing = await api.get(route('conversations.index', { assistant: resident.assistant.id, worldSessionId }));
				if (existing.ok) {
					const conversations = await existing.json();
					if (conversations.length > 0) {
						if (active) setConversationId(conversations[0].id);
						return;
					}
				}

				const created = await createConversation(resident.assistant.id);
				if (!created.ok) throw new Error('Unable to start a conversation');
				const conversation = await created.json();
				if (active) setConversationId(conversation.id);
			} catch (error) {
				closeAfterError(error);
			}
		};

		void resolveConversation();
		return () => { active = false; };
	}, [resident.assistant.id, worldSessionId]);

	const speakReply = async (rawText, ttsInstructions) => {
		const text = stripForSpeech(rawText);
		if (!text || !speaks(resident.assistant.body)) return;
		try {
			const payload = { text };
			if (ttsInstructions) payload.instructions = ttsInstructions;
			const response = await api.post(route('voice.synthesize', { assistant: resident.assistant.id }), payload);
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.message || 'Synthesis failed');
			}
			const duration = await onVoiceAudio(await response.blob());
			clearTimeout(speakingTimeoutRef.current);
			setIsResidentSpeaking(true);
			speakingTimeoutRef.current = setTimeout(() => setIsResidentSpeaking(false), (duration ?? 0) * 1000);
		} catch (error) {
			addToast(error.message || 'Failed to play voice response', 'error');
		}
	};

	const { messages, isLoading, sendMessage } = useConversationChat({
		assistantId: resident.assistant.id,
		conversationId,
		portraitType,
		poseNames,
		onPoseChange: ({ name, triggerId }) => {
			onPoseTrigger?.({ residentId: resident.id, name, triggerId });
		},
		onLoadError: () => { addToast('Unable to load this conversation', 'error'); onClose(); },
		addToast,
		fetchEmotions,
		onVoiceReply: (text, ttsInstructions) => { void speakReply(text, ttsInstructions); },
		onAction,
		onResponse: (data) => {
			if (data.inventory) onInventory?.(data.inventory);
			if (data.learnedFacts?.length) onLearnedFacts?.(data.learnedFacts);
			if (data.handoverRequest) onHandoverRequest?.(data.handoverRequest);
			if (data.questOffer) onQuestOffer?.(data.questOffer);
			if (goods.length > 0 || data.changes?.items?.length) setGoodsVersion((version) => version + 1);
		},
		extraParams: worldSessionId && getPositions
			? { worldId: world.id, regionId: world.regionId, worldSessionId, get positions() { return getPositions(); }, get residentPosture() { return getResidentPosture(resident.id); }, get residentState() { return getResidentState?.(resident.id) ?? null; }, get userState() { return getUserState?.() ?? null; }, get occupiedSpots() { return getOccupiedSpots?.(resident.id) ?? []; }, get stackedSpots() { return getStackedSpots?.() ?? []; } }
			: { worldId: world.id, regionId: world.regionId, get residentPosture() { return getResidentPosture(resident.id); }, get residentState() { return getResidentState?.(resident.id) ?? null; }, get userState() { return getUserState?.() ?? null; }, get occupiedSpots() { return getOccupiedSpots?.(resident.id) ?? []; }, get stackedSpots() { return getStackedSpots?.() ?? []; } },
	});

	useEffect(() => {
		if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [messages]);

	const handleSpeechEnd = async (audioBlob) => {
		const formData = new FormData();
		formData.append('audio', audioBlob, 'speech.wav');
		setIsTranscribing(true);
		try {
			const response = await api.postForm(route('voice.transcribe', { assistant: resident.assistant.id }), formData);
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.message || 'Transcription failed');
			}
			const { text } = await response.json();
			const words = spokenWords(text);
			if (words && conversationId) sendMessage(words, { voiceMode: true });
		} catch (error) {
			addToast(error.message || 'Failed to transcribe audio', 'error');
		} finally {
			setIsTranscribing(false);
		}
	};

	const { isListening, isSpeaking, error: voiceError, start: startVoiceMode, stop: stopVoiceMode } = useVoiceMode({ onSpeechEnd: handleSpeechEnd });

	// A reply that arrived while voice mode was off is still her speaking;
	// history loaded when the chat opens has server ids and is skipped.
	const lastReplyIdRef = useRef(null);
	useEffect(() => {
		const last = messages[messages.length - 1];
		if (!last || last.role !== 'assistant' || last.loading || !String(last.id).startsWith('temp-') || last.id === lastReplyIdRef.current) return;
		lastReplyIdRef.current = last.id;
		if (!isListening) onSilentReply?.(last.content);
	}, [messages, isListening, onSilentReply]);

	useEffect(() => {
		if (voiceError) addToast(voiceError, 'error');
	}, [voiceError, addToast]);

	useEffect(() => () => {
		stopVoiceMode();
		clearTimeout(speakingTimeoutRef.current);
	}, [stopVoiceMode]);

	useEffect(() => {
		if (!actionSenderRef) return undefined;
		actionSenderRef.current = (line) => queueLine(line);
		return () => { actionSenderRef.current = null; };
	}, [actionSenderRef]);

	useEffect(() => {
		if (openingLine?.text && sentOpeningKeyRef.current !== openingLine.key) {
			sentOpeningKeyRef.current = openingLine.key;
			queuedLines.current.push(openingLine.text);
		}
		if (queuedLines.current.length === 0 || !conversationId || isLoading) return;
		void sendMessage(joinLines(queuedLines.current.splice(0)), { voiceMode: isListening });
	}, [queueVersion, conversationId, isLoading, sendMessage, isListening, openingLine]);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.key !== 'Enter' || event.defaultPrevented || isTypingTarget(event.target)) return;
			event.preventDefault();
			inputRef.current?.focus();
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, []);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'KeyV' || event.repeat || isTypingTarget(event.target)) return;
			event.preventDefault();
			if (isListening) stopVoiceMode();
			else startVoiceMode();
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [isListening, startVoiceMode, stopVoiceMode]);

	const voiceStatus = !isListening ? null
		: isSpeaking ? 'HEARING YOU'
			: isTranscribing || isLoading ? 'PROCESSING'
				: isResidentSpeaking ? 'SPEAKING'
					: 'LISTENING';

	const handleSend = (event) => {
		event.preventDefault();
		const text = input.trim();
		if ((!text && !pendingImage) || !conversationId || isLoading) return;
		const image = pendingImage;
		setInput('');
		setPendingImage(null);
		localStorage.removeItem(draftKey);
		sendMessage(text, { image });
		inputRef.current?.blur();
	};

	const handleInputChange = (event) => {
		const value = event.target.value;
		setInput(value);
		if (value.trim()) localStorage.setItem(draftKey, value);
		else localStorage.removeItem(draftKey);
	};

	const handleImageSelect = (event) => {
		const file = event.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => setPendingImage(reader.result);
		reader.readAsDataURL(file);
		event.target.value = '';
	};

	return (
		<div className="flex h-full flex-col border border-line-1 bg-bg-0/90 backdrop-blur-sm">
			<header className="flex items-center justify-between gap-3 border-b border-line-1 px-4 py-3">
				<div className="min-w-0">
					<p className="text-fg-3 text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">TALKING WITH</p>
					<p className="flex items-center gap-2 text-accent text-sm tracking-[calc(var(--hud-label-tracking)*0.3125)]"><span className="h-2 w-2 shrink-0 rounded-full bg-accent" />{resident.assistant.name}</p>
				</div>
				<div className="flex items-center gap-3">
					{voiceStatus && <span className="text-accent text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">{voiceStatus}</span>}
					{worldSessionId && (
						<button type="button" onClick={() => setIsGiveOpen((open) => !open)} title={`Give ${resident.assistant.name} credits or items`} aria-pressed={isGiveOpen} className={`cursor-pointer transition-colors ${isGiveOpen ? 'text-accent' : 'text-fg-3 hover:text-fg-1'}`}>
							<Gift size={16} />
						</button>
					)}
					<button type="button" onClick={isListening ? stopVoiceMode : startVoiceMode} title={isListening ? 'Turn voice mode off (V)' : 'Turn voice mode on (V)'} className={`cursor-pointer ${isListening ? 'text-accent' : 'text-fg-3 hover:text-fg-1'}`}>
						{isListening ? <Mic size={16} /> : <MicOff size={16} />}
					</button>
					<button type="button" onClick={onClose} className="text-fg-3 text-xs hover:text-fg-1 cursor-pointer">END (ESC)</button>
				</div>
			</header>
			<GoodsStrip goods={goods} onPick={(item) => queueLine(askForLine(item))} />
			<div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar">
				{messages.map((msg) => (
					<ChatMessage key={msg.id} msg={msg} assistantName={resident.assistant.name} />
				))}
				{questOffer && (
					<button type="button" onClick={() => onOpenQuestOffer?.()} className="hud-enter-rise flex w-full items-center gap-3 border border-accent/50 bg-accent/10 px-3 py-2 text-left cursor-pointer transition-colors hover:bg-accent/20">
						<span className="h-2 w-2 shrink-0 rotate-45 border border-accent hud-glow-sm" />
						<span className="min-w-0 flex-1">
							<span className="block text-accent text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)]">A QUEST</span>
							<span className="block truncate text-fg-1 text-sm">{questOffer.questTitle}</span>
						</span>
					</button>
				)}
			</div>
			{isGiveOpen && <GivePanel inventory={inventory} recipientName={resident.assistant.name} isGiving={isGiving} onGive={give} onClose={() => setIsGiveOpen(false)} />}
			{pendingImage && (
				<div className="flex items-center gap-2 border-t border-line-1 px-3 py-2">
					<img src={pendingImage} alt="Pending upload" className="h-16 w-16 object-cover rounded border border-line-1" />
					<button type="button" onClick={() => setPendingImage(null)} className="text-danger text-xs hover:text-danger cursor-pointer">✕</button>
				</div>
			)}
			<form onSubmit={handleSend} className="flex items-center gap-2 border-t border-line-1 p-3">
				<input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
				<button type="button" onClick={() => fileInputRef.current?.click()} disabled={!conversationId || isLoading} title="Attach an image" className="text-fg-3 hover:text-accent transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-default">
					📎
				</button>
				<input
					ref={inputRef}
					value={input}
					onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.blur(); }}
					onChange={handleInputChange}
					placeholder="Enter to type, Esc to keep walking"
					disabled={!conversationId || isLoading}
					className="min-w-0 flex-1 bg-bg-1 px-3 py-2 text-sm text-fg-1 outline-none"
				/>
				<button disabled={!conversationId || isLoading || (!input.trim() && !pendingImage)} className="button-primary text-[0.7rem]">
					{isLoading ? '...' : 'SEND'}
				</button>
			</form>
		</div>
	);
}
