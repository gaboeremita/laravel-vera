import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api } from '../../utils/api.js';
import WorldScene from '../../components/world/WorldScene.jsx';
import WorldChat from '../../components/world/WorldChat.jsx';
import WorldTrackPlayer from '../../components/world/audio/WorldTrackPlayer.jsx';
import { CONVERSATION_END_DISTANCE, conversationRangeState } from '../../components/world/residents/conversationRange.js';
import { isTypingTarget } from '../../components/world/navigation/keyboardFocus.js';
import { RESIDENT_BUSY, executeAction } from '../../components/world/residents/residentActions.js';
import { speakingSeconds } from '../../components/world/residents/residentMotion.js';
import { stripForSpeech } from '../../utils/parsers.js';
import { useResidentAgency } from '../../hooks/world/useResidentAgency.js';
import { useResidentConversations } from '../../hooks/world/useResidentConversations.js';
import ConversationObserverPanel from '../../components/world/residents/ConversationObserverPanel.jsx';
import { finishActivity, startActivity } from '../../components/world/activities/activityLog.js';
import OffscreenIndicator from '../../components/world/environment/OffscreenIndicator.jsx';
import WorldMap from '../../components/world/map/WorldMap.jsx';
import ZoneTitleCard from '../../components/world/hud/ZoneTitleCard.jsx';
import LocationReadout from '../../components/world/hud/LocationReadout.jsx';
import SwimOverlay from '../../components/world/hud/SwimOverlay.jsx';
import PostureHint from '../../components/world/hud/PostureHint.jsx';
import FocusPrompt from '../../components/world/hud/FocusPrompt.jsx';
import InspectCard from '../../components/world/hud/InspectCard.jsx';
import ActivityProgress from '../../components/world/hud/ActivityProgress.jsx';
import ActionLine from '../../components/world/hud/ActionLine.jsx';
import ControlsLegend from '../../components/world/hud/ControlsLegend.jsx';
import PauseOverlay from '../../components/world/hud/PauseOverlay.jsx';
import { greetingResident } from '../../components/world/residents/greetOnArrival.js';
import PassageConfirm from '../../components/world/hud/PassageConfirm.jsx';
import { contextLineFor, usePlayerActivities } from '../../hooks/world/usePlayerActivities.js';
import { fullSpotIds, releaseAllSpots, stackedSpots } from '../../components/world/navigation/spotOccupancy.js';
import { readVoiceEnabled, storeVoiceEnabled } from '../../components/world/audio/worldVoice.js';
import { useResidentRoutes } from '../../hooks/world/useResidentRoutes.js';
import PerformanceOverlay from '../../components/world/hud/PerformanceOverlay.jsx';
import CreditsReadout from '../../components/world/hud/CreditsReadout.jsx';
import InventoryPanel from '../../components/world/hud/InventoryPanel.jsx';
import MadeItemCard from '../../components/world/hud/MadeItemCard.jsx';
import LearnedFactsPanel from '../../components/world/hud/LearnedFactsPanel.jsx';
import HandoverRequestConfirm from '../../components/world/hud/HandoverRequestConfirm.jsx';
import NarrationCard from '../../components/world/hud/NarrationCard.jsx';
import { changeLines } from '../../components/world/inventory/inventoryChanges.js';
import useInventory from '../../hooks/world/useInventory.js';
import useKnownFacts from '../../hooks/world/useKnownFacts.js';
import useQuests from '../../hooks/world/useQuests.js';
import QuestTracker from '../../components/world/quests/QuestTracker.jsx';
import BeatNotice from '../../components/world/quests/BeatNotice.jsx';
import EndingCard from '../../components/world/quests/EndingCard.jsx';
import QuestOfferCard from '../../components/world/quests/QuestOfferCard.jsx';
import QuestLogPanel from '../../components/world/quests/QuestLogPanel.jsx';
import { areaIn } from '../../components/world/navigation/zoneAccess.js';
import useCreatorMenu from '../../hooks/world/useCreatorMenu.js';
import CreatorMenu from '../../components/world/creator/CreatorMenu.jsx';
import CreatorArrivalFlash from '../../components/world/creator/CreatorArrivalFlash.jsx';
import CreatorResidentMenu from '../../components/world/creator/CreatorResidentMenu.jsx';
import { zoneLanding } from '../../components/world/navigation/zoneLanding.js';
import { homeState } from '../../components/world/residents/residentHome.js';
import { zoneAt, zoneTree } from '../../components/world/navigation/worldLocation.js';
import { busyOthers } from '../../components/world/residents/busyResidents.js';

const INVITE_MS = 30000;
const LISTEN_DISTANCE = 12;
const NEARBY_CONVERSATION_CHECK_MS = 500;
const LANDING_POLL_MS = 200;
const SUMMON_SIDE_METERS = 1;

export default function WorldPage() {
	const { worldId } = useParams();
	const [searchParams] = useSearchParams();
	const sessionId = searchParams.get('session');
	const navigate = useNavigate();
	const { addToast, setHidePortrait } = useOutletContext();
	const [worldData, setWorldData] = useState(null);
	const [region, setRegion] = useState(null);
	const [arrivalFacing, setArrivalFacing] = useState(null);
	const travelingRef = useRef(false);
	const [session, setSession] = useState(null);
	const [status, setStatus] = useState('loading');
	const [nearbyResident, setNearbyResident] = useState(null);
	const [pickedResidentId, setPickedResidentId] = useState(null);
	const [chatResident, setChatResident] = useState(null);
	const [activePose, setActivePose] = useState(null);
	const [thoughts, setThoughts] = useState({});
	const [speech, setSpeech] = useState({});
	const [invite, setInvite] = useState(null);
	const [observed, setObserved] = useState(null);
	const [residentMenu, setResidentMenu] = useState(null);
	const [movingResident, setMovingResident] = useState(null);
	const [nearbyConversation, setNearbyConversation] = useState(null);
	const [paused, setPaused] = useState(false);
	const [voiceEnabled, setVoiceEnabled] = useState(readVoiceEnabled);
	const [showPerformance, setShowPerformance] = useState(false);
	const performanceStats = useRef(null);
	const residentDetails = useRef(new Map());
	const [voiceUntil, setVoiceUntil] = useState(0);
	const pausedRef = useRef(false);
	const [pendingPassage, setPendingPassage] = useState(null);
	const [inventoryOpen, setInventoryOpen] = useState(false);
	const [learnedOpen, setLearnedOpen] = useState(false);
	const [questLogOpen, setQuestLogOpen] = useState(false);
	const [handoverRequest, setHandoverRequest] = useState(null);
	const [questOffer, setQuestOffer] = useState(null);
	const [questOfferOpen, setQuestOfferOpen] = useState(false);
	const [isAnsweringOffer, setIsAnsweringOffer] = useState(false);
	const [isAnsweringRequest, setIsAnsweringRequest] = useState(false);
	const [narration, setNarration] = useState(null);
	const [busyItemId, setBusyItemId] = useState(null);
	const [chatOpeningLine, setChatOpeningLine] = useState(null);
	const { inventory, applyInventory, receivedMadeItem, dismissReceivedMadeItem } = useInventory(worldId, sessionId, addToast);
	const { knownFacts, applyLearnedFacts, forgetFact } = useKnownFacts(worldId, sessionId, addToast);
	const quests = useQuests(worldId, sessionId, addToast, applyInventory);
	const applyQuestRun = quests.applyRun;
	const creator = useCreatorMenu({ worldId, sessionId, initiallyUnlocked: Boolean(session?.creatorUnlocked), addToast });
	const creatorOpenRef = useRef(false);
	const creatorKeyHandler = useRef(null);
	const toggleCreator = creator.toggle;
	const [flying, setFlying] = useState(false);
	const [fastWalk, setFastWalk] = useState(false);
	const [showZones, setShowZones] = useState(false);
	const [arrivals, setArrivals] = useState([]);
	const [flashKey, setFlashKey] = useState(null);
	const pendingLanding = useRef(null);
	const pendingPassageRef = useRef(null);
	const passageActionsRef = useRef({ confirm: () => {}, cancel: () => {} });
	const chatResidentRef = useRef(null);
	const userClaimRef = useRef(null);
	const residentClaimsRef = useRef(new Map());
	const creatorTalksRef = useRef(new Map());
	const creatorWalksRef = useRef(new Set());
	const latestPosition = useRef(null);
	const residentPositions = useRef(new Map());
	const residentVoices = useRef(new Map());
	const playerView = useRef(null);
	const offscreenIndicator = useRef(null);
	const navigation = useRef(null);
	const residentCommands = useRef(new Map());
	const occupiedSpots = useRef(new Map());
	const [floorMaps, setFloorMaps] = useState([]);
	const [mapExpanded, setMapExpanded] = useState(false);
	const [conversationRange, setConversationRange] = useState('ok');
	const playerState = useRef(null);
	const playerCommands = useRef(null);
	const collisionWorldRef = useRef(null);
	const actionSender = useRef(null);
	const focusLabelRef = useRef(null);
	const [location, setLocation] = useState(null);
	const [titleCard, setTitleCard] = useState(null);
	const [pendingTitleCard, setPendingTitleCard] = useState(null);
	const [movement, setMovement] = useState('walking');
	const [focusedObject, setFocusedObject] = useState(null);
	const [nearbyObjectIds, setNearbyObjectIds] = useState([]);

	const world = useMemo(() => {
		if (!worldData || !region) return null;
		const states = session?.residentStates ?? {};
		const residents = worldData.residents.filter((resident) => (states[resident.id]?.regionId ?? resident.regionId) === region.id);
		return { ...region, id: worldData.id, regionId: region.id, residents };
	}, [worldData, region, session]);
	const linkedPassageIds = useMemo(() => new Set((region?.links ?? []).map((link) => link.passageId)), [region]);

	useEffect(() => {
		setHidePortrait(true);
		return () => setHidePortrait(false);
	}, [setHidePortrait]);

	useEffect(() => {
		let superseded = false;
		const load = async () => {
			try {
				const response = await api.get(route('worlds.show', { world: worldId }));
				if (!response.ok) throw new Error('World unavailable');
				const data = await response.json();
				let selectedSession = null;
				let regionId = data.spawnRegionId;

				if (sessionId) {
					const sessionsResponse = await api.get(route('worlds.sessions.index', { world: worldId }));
					if (!sessionsResponse.ok) throw new Error('World session unavailable');
					const sessions = await sessionsResponse.json();
					selectedSession = sessions.find((item) => String(item.id) === String(sessionId)) ?? null;
					if (!selectedSession) throw new Error('World session unavailable');
					const resumeResponse = await api.post(route('worlds.sessions.resume', { world: worldId, session: sessionId }));
					const resumed = await resumeResponse.json();
					if (!resumeResponse.ok) throw new Error(resumed.message || 'World session unavailable');
					selectedSession = { ...selectedSession, ...resumed };
					regionId = selectedSession.regionId;
				}

				if (!regionId) throw new Error('This world has no spawn point yet.');
				const regionResponse = await api.get(route('worlds.regions.show', { world: worldId, region: regionId }));
				if (!regionResponse.ok) throw new Error('Region unavailable');
				const regionData = await regionResponse.json();
				if (!regionData.environmentUrl) throw new Error('This region has no environment asset.');
				if (superseded) return;

				setSession(selectedSession);
				setArrivalFacing(selectedSession?.arrivalFacing ?? null);
				setWorldData(data);
				setRegion(regionData);
				setStatus('entering');
			} catch (error) {
				if (superseded) return;
				addToast(error.message || 'Failed to load world', 'error');
				setStatus('error');
			}
		};
		void load();
		return () => {
			superseded = true;
		};
	}, [addToast, worldId, sessionId]);

	const persistPosition = useCallback(async () => {
		if (!sessionId || !latestPosition.current) return;
		const [x, y, z] = latestPosition.current;
		const response = await api.put(route('worlds.sessions.position.update', { world: worldId, session: sessionId }), { position: { x, y, z } });
		if (response.status === 404) navigate(`/worlds/${worldId}/sessions`);
	}, [worldId, sessionId, navigate]);

	useEffect(() => {
		latestPosition.current = null;
	}, [sessionId]);

	useEffect(() => {
		if (!sessionId) return undefined;
		const interval = setInterval(persistPosition, 10000);
		return () => {
			clearInterval(interval);
			void persistPosition();
		};
	}, [sessionId, persistPosition]);

	const persistResidentStates = useCallback(async () => {
		if (!sessionId) return;
		await Promise.all([...residentCommands.current].map(async ([residentId, commands]) => {
			try {
				const response = await api.put(route('worlds.sessions.residents.state.update', { world: worldId, session: sessionId, resident: residentId }), commands.state());
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
			} catch (error) {
				console.error(`[WorldPage] could not save resident ${residentId}'s state`, error);
			}
		}));
	}, [worldId, sessionId]);

	useEffect(() => {
		if (!sessionId) return undefined;
		const interval = setInterval(persistResidentStates, 10000);
		return () => {
			clearInterval(interval);
			void persistResidentStates();
		};
	}, [sessionId, persistResidentStates]);

	const exit = useCallback(() => {
		releaseAllSpots(occupiedSpots.current, 'user');
		persistPosition();
		void persistResidentStates();
		navigate(`/worlds/${worldId}/sessions`);
	}, [navigate, persistPosition, persistResidentStates, worldId]);
	useEffect(() => {
		pausedRef.current = paused;
		if (paused && document.activeElement instanceof HTMLElement) document.activeElement.blur();
	}, [paused]);
	useEffect(() => {
		creatorOpenRef.current = creator.open;
	}, [creator.open]);

	// Registered before any other world key handler, so while paused P is
	// the only world key that does anything.
	useEffect(() => {
		const keyDown = (event) => {
			if (isTypingTarget(event.target)) return;
			if (pendingPassageRef.current) {
				event.stopImmediatePropagation();
				if (event.repeat) return;
				if (event.code === 'Enter' || event.code === 'NumpadEnter') passageActionsRef.current.confirm();
				else if (event.code === 'Escape') passageActionsRef.current.cancel();
				return;
			}
			if (creatorOpenRef.current && creatorKeyHandler.current?.locked) {
				event.stopImmediatePropagation();
				if (creatorKeyHandler.current(event)) event.preventDefault();
				return;
			}
			if (event.code === 'KeyT' && sessionId && !pausedRef.current) {
				event.stopImmediatePropagation();
				if (!event.repeat) toggleCreator();
				return;
			}
			if (creatorOpenRef.current) {
				event.stopImmediatePropagation();
				if (creatorKeyHandler.current?.(event)) event.preventDefault();
				return;
			}
			if (event.code === 'KeyP') {
				event.stopImmediatePropagation();
				if (!event.repeat) setPaused((current) => !current);
				return;
			}
			if (pausedRef.current) event.stopImmediatePropagation();
		};
		window.addEventListener('keydown', keyDown, true);
		return () => window.removeEventListener('keydown', keyDown, true);
	}, [sessionId, toggleCreator]);

	useEffect(() => {
		chatResidentRef.current = chatResident;
	}, [chatResident]);

	// The user is busy with whoever they chat with, or with the one resident
	// on her way to talk to them or waiting for an answer.
	const getUserBusyWith = useCallback(() => chatResidentRef.current?.id ?? userClaimRef.current, []);
	const claimUser = useCallback((residentId) => {
		const busyWith = getUserBusyWith();
		if (busyWith !== null && busyWith !== residentId) return false;
		userClaimRef.current = residentId;
		return true;
	}, [getUserBusyWith]);
	const releaseUser = useCallback((residentId) => {
		if (userClaimRef.current === residentId) userClaimRef.current = null;
	}, []);

	const openChat = useCallback((resident) => {
		if (!sessionId) {
			addToast(`Open a session of this world to talk with ${resident.assistant.name}`, 'error');
			return;
		}
		setChatResident(resident);
		setPickedResidentId(null);
		setObserved(null);
		setMapExpanded(false);
		setInvite((current) => (current?.residentId === resident.id ? null : current));
	}, [sessionId, addToast]);
	const talkToVendor = useCallback((resident, line) => {
		openChat(resident);
		setChatOpeningLine({ key: Date.now(), residentId: resident.id, text: line });
	}, [openChat]);
	const closeChat = useCallback(() => {
		setChatResident(null);
		setHandoverRequest(null);
		setQuestOffer(null);
		setQuestOfferOpen(false);
	}, []);

	const answerQuestOffer = useCallback(async (accept) => {
		if (!questOffer) return;
		setIsAnsweringOffer(true);
		try {
			const response = await api.post(route('worlds.sessions.quest-offers.answer', { world: worldId, session: sessionId, offer: questOffer.id }), { accept });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			applyQuestRun(body.run);
			actionSender.current?.(body.line);
		} catch (error) {
			addToast(error.message || 'Unable to answer the offer', 'error');
		} finally {
			setIsAnsweringOffer(false);
			setQuestOffer(null);
			setQuestOfferOpen(false);
		}
	}, [questOffer, worldId, sessionId, applyQuestRun, addToast]);

	const showNarration = useCallback((title, body) => {
		setNarration({ key: Date.now(), title, narration: body.narration, succeeded: body.succeeded ?? true, changes: changeLines(body.changes) });
	}, []);

	const answerHandoverRequest = useCallback(async (accept) => {
		if (!handoverRequest) return;
		setIsAnsweringRequest(true);
		try {
			const response = await api.post(route('worlds.sessions.handover-requests.answer', { world: worldId, session: sessionId, handoverRequest: handoverRequest.id }), { accept });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			applyInventory(body.inventory);
			actionSender.current?.(body.line);
		} catch (error) {
			addToast(error.message || 'Unable to answer the request', 'error');
		} finally {
			setIsAnsweringRequest(false);
			setHandoverRequest(null);
		}
	}, [handoverRequest, worldId, sessionId, applyInventory, addToast]);

	const examineItem = useCallback(async (item) => {
		setBusyItemId(item.itemId);
		try {
			const response = await api.get(route('worlds.sessions.items.examine', { world: worldId, session: sessionId, item: item.itemId }));
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			showNarration(`EXAMINING ${item.name.toUpperCase()}`, body);
			applyLearnedFacts(body.learnedFacts);
		} catch (error) {
			addToast(error.message || `Unable to examine ${item.name}`, 'error');
		} finally {
			setBusyItemId(null);
		}
	}, [worldId, sessionId, showNarration, applyLearnedFacts, addToast]);

	const tryItem = useCallback(async (item, attempt) => {
		setBusyItemId(item.itemId);
		try {
			const response = await api.post(route('worlds.sessions.items.use', { world: worldId, session: sessionId, item: item.itemId }), { attempt });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			applyInventory(body.inventory);
			showNarration(`USING ${item.name.toUpperCase()}`, body);
		} catch (error) {
			addToast(error.message || `Unable to use ${item.name}`, 'error');
		} finally {
			setBusyItemId(null);
		}
	}, [worldId, sessionId, applyInventory, showNarration, addToast]);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'Tab' || event.repeat || isTypingTarget(event.target) || !sessionId) return;
			event.preventDefault();
			setInventoryOpen(true);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [sessionId]);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'KeyJ' || event.repeat || isTypingTarget(event.target) || !sessionId) return;
			event.preventDefault();
			setLearnedOpen(true);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [sessionId]);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'KeyK' || event.repeat || isTypingTarget(event.target) || !sessionId) return;
			event.preventDefault();
			setQuestLogOpen(true);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [sessionId]);

	const abandonQuest = useCallback(async (runId) => {
		try {
			const response = await api.post(route('worlds.sessions.quest-runs.abandon', { world: worldId, session: sessionId, questRun: runId }), {});
			const body = await response.json();
			if (!response.ok) throw new Error(body.message);
			applyQuestRun(body);
		} catch (error) {
			addToast(error.message || 'Unable to abandon the quest', 'error');
		}
	}, [worldId, sessionId, applyQuestRun, addToast]);

	const enterRegion = useCallback(async (arrival) => {
		const [regionResponse, sessionsResponse] = await Promise.all([
			api.get(route('worlds.regions.show', { world: worldId, region: arrival.regionId })),
			api.get(route('worlds.sessions.index', { world: worldId })),
		]);
		if (!regionResponse.ok || !sessionsResponse.ok) throw new Error('Region unavailable');
		const [nextRegion, sessions] = await Promise.all([regionResponse.json(), sessionsResponse.json()]);
		releaseAllSpots(occupiedSpots.current, 'user');
		residentPositions.current.clear();
		occupiedSpots.current.clear();
		setSession(sessions.find((item) => String(item.id) === String(sessionId)) ?? null);
		setArrivalFacing(arrival.facing);
		setLocation(null);
		setRegion(nextRegion);
		setStatus('entering');
	}, [worldId, sessionId]);
	const travel = useCallback(async (passage) => {
		if (travelingRef.current || !sessionId || !region) return;
		travelingRef.current = true;
		setChatResident(null);
		const followerIds = [...residentCommands.current].filter(([, commands]) => commands.isFollowing?.()).map(([residentId]) => residentId);
		try {
			await persistResidentStates();
			latestPosition.current = null;
			const response = await api.post(route('worlds.sessions.travel', { world: worldId, session: sessionId }), { regionId: region.id, passageId: passage.id, followerIds });
			const arrival = await response.json();
			if (!response.ok) throw new Error(arrival.message || 'Unable to go through this passage');
			await enterRegion(arrival);
		} catch (error) { addToast(error.message || 'Unable to go through this passage', 'error'); } finally { travelingRef.current = false; }
	}, [addToast, persistResidentStates, region, sessionId, worldId, enterRegion]);
	const requestPassage = useCallback((passage) => {
		const link = (region?.links ?? []).find((item) => item.passageId === passage.id);
		if (!link || travelingRef.current) return;
		setPendingPassage({ passage, toRegionName: link.targetRegionName });
	}, [region]);
	useEffect(() => {
		pendingPassageRef.current = pendingPassage;
		passageActionsRef.current = {
			confirm: async () => {
				const { passage } = pendingPassage;
				await travel(passage);
				setPendingPassage(null);
			},
			cancel: () => setPendingPassage(null),
		};
	}, [pendingPassage, travel]);
	const handlePlayerPositionChange = useCallback((position) => { latestPosition.current = position; }, []);
	const getPositions = useCallback(() => {
		const residents = {};
		for (const [residentId, position] of residentPositions.current) residents[residentId] = { x: position.x, y: position.y, z: position.z };
		const foot = playerState.current?.footPosition;
		if (foot) return { user: { x: foot.x, y: foot.y, z: foot.z }, residents };
		const saved = latestPosition.current;
		return saved ? { user: { x: saved[0], y: saved[1], z: saved[2] }, residents } : { residents };
	}, []);
	const getUserState = useCallback(() => {
		const state = playerState.current;
		return state ? { posture: state.posture, spotId: state.spotId, activityId: state.activityId } : null;
	}, []);
	const getOccupiedSpots = useCallback((residentId) => fullSpotIds(occupiedSpots.current, world?.layout, residentId), [world?.layout]);
	const getStackedSpots = useCallback(() => stackedSpots(occupiedSpots.current), []);
	const handleWorldReady = useCallback(() => setStatus('ready'), []);
	const handleWorldError = useCallback((error) => {
		addToast(error?.message || 'Failed to initialize world', 'error');
		setStatus('error');
	}, [addToast]);

	useEffect(() => {
		if (!chatResident) return undefined;
		let frame = null;
		let lastState = null;
		const checkRange = () => {
			const eye = latestPosition.current;
			const residentPosition = residentPositions.current.get(chatResident.id);
			if (eye && residentPosition) {
				const state = conversationRangeState(Math.hypot(eye[0] - residentPosition.x, eye[2] - residentPosition.z));
				if (state !== lastState) {
					lastState = state;
					setConversationRange(state);
				}
				if (state === 'ended') {
					addToast(`${chatResident.assistant.name} is out of talking range (more than ${CONVERSATION_END_DISTANCE} m away)`, 'info');
					setConversationRange('ok');
					closeChat();
					return;
				}
			}
			frame = requestAnimationFrame(checkRange);
		};
		frame = requestAnimationFrame(checkRange);
		return () => cancelAnimationFrame(frame);
	}, [chatResident, closeChat, addToast]);

	useEffect(() => {
		const keyDown = (event) => {
			if (isTypingTarget(event.target)) return;
			if (event.code === 'Escape') setMapExpanded(false);
			else if (event.code === 'KeyM') setMapExpanded((expanded) => !expanded);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, []);

	const toggleVoice = useCallback(() => {
		setVoiceEnabled((enabled) => {
			storeVoiceEnabled(!enabled);
			return !enabled;
		});
	}, []);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'KeyI' || event.repeat || isTypingTarget(event.target)) return;
			setShowPerformance((shown) => !shown);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, []);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.code !== 'KeyO' || event.repeat || isTypingTarget(event.target)) return;
			toggleVoice();
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [toggleVoice]);

	const hasMultipleFloors = (world?.layout?.floors?.length ?? 0) > 1;
	const lastZoneIdRef = useRef(null);
	const handleLocationChange = useCallback(({ floor, zone, zoneChain, announce }) => {
		setLocation({ floor, zone, zoneChain });
		// Quests hear zone crossings from saved positions, which otherwise save only every 10 seconds.
		if ((zone?.id ?? null) !== lastZoneIdRef.current) {
			lastZoneIdRef.current = zone?.id ?? null;
			void persistPosition();
		}
		if (!announce || !zone) return;
		const card = { key: crypto.randomUUID(), zoneName: zone.name, contextLine: contextLineFor(world.layout, zone, { withFloor: hasMultipleFloors }) };
		if (mapExpanded) setPendingTitleCard(card);
		else setTitleCard(card);
	}, [world, hasMultipleFloors, mapExpanded, persistPosition]);

	if (!mapExpanded && pendingTitleCard) {
		setTitleCard(pendingTitleCard);
		setPendingTitleCard(null);
	}

	const getResidentPosture = useCallback((residentId) => residentCommands.current.get(residentId)?.posture() ?? 'standing', []);
	const getResidentState = useCallback((residentId) => residentCommands.current.get(residentId)?.bodyState() ?? null, []);

	const getFollowTarget = useCallback(() => {
		const view = playerView.current;
		if (!view) return null;
		return { x: view.x + Math.sin(view.yaw), y: view.y, z: view.z + Math.cos(view.yaw) };
	}, []);

	const runResidentAction = useCallback(async (resident, action, { reason = null, narration = null, fromUser = true } = {}) => {
		const log = { worldId, sessionId, residentId: resident.id };
		const name = resident.assistant.name;
		const record = async (entry) => {
			if (!sessionId) return null;
			try {
				return await startActivity(log, { ...entry, position: residentPositions.current.get(resident.id) });
			} catch (error) {
				console.error(`[WorldPage] could not record ${name}'s ${entry.verb} action`, error);
				addToast(`Could not record ${name}'s action (${error.message}), so she won't remember it`, 'error');
				return null;
			}
		};
		const report = async (activityId, result) => {
			if (!activityId) return;
			try {
				await finishActivity(log, activityId, result);
			} catch (error) {
				console.error(`[WorldPage] could not report the outcome of ${name}'s action`, error);
				addToast(`Could not save how ${name}'s action went (${error.message})`, 'error');
			}
		};

		const activityId = await record({ verb: action.verb, target: action.target ?? null, activity: action.activity ?? null, reason, narration });
		const result = await executeAction(action, {
			commands: residentCommands.current.get(resident.id),
			layout: world?.layout,
			getFollowTarget,
			fromUser,
			zoneAccess: resident.zoneAccess,
			area: areaIn(resident, world?.regionId),
			residentId: resident.id,
			occupiedSpots: occupiedSpots.current,
			onStepStart: (step, index, total) => record({ verb: step.verb, target: step.verb === 'do' ? step.description : step.target, activity: step.activity, reason: `step ${index + 1} of ${total} of ${action.target}` }),
			onStepEnd: (step, index, stepResult, stepActivityId) => report(stepActivityId, stepResult),
		});
		if (result.outcome === 'failed') {
			const attempted = action.verb === 'plan' ? action.target : action.target ? `${action.verb.replace('_', ' ')} ${action.target}` : action.verb;
			console.error(`[WorldPage] ${name} could not ${attempted}: ${result.reason}`);
			addToast(`${name} couldn't ${attempted}: ${result.reason}`, 'error');
		}
		await report(activityId, result);
	}, [worldId, sessionId, world, getFollowTarget, addToast]);

	const handleChatAction = useCallback((action, narration) => {
		if (chatResident) void runResidentAction(chatResident, action, { narration });
	}, [chatResident, runResidentAction]);

	useEffect(() => {
		if (!chatResident) return undefined;
		const keyDown = (event) => {
			if (isTypingTarget(event.target)) return;
			if (event.code === 'KeyF') void runResidentAction(chatResident, { verb: 'follow' }, { reason: 'direct control' });
			if (event.code === 'KeyX') void runResidentAction(chatResident, { verb: 'stop' }, { reason: 'direct control' });
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [chatResident, runResidentAction]);

	const handleResidentVoice = useCallback((seconds) => {
		setVoiceUntil((current) => Math.max(current, Date.now() + seconds * 1000));
	}, []);

	const playResidentVoice = useCallback(async (audioBlob) => {
		const playPositional = chatResident && residentVoices.current.get(chatResident.id);
		const duration = playPositional ? await playPositional(audioBlob) : null;
		if (duration !== null) return duration;
		const url = URL.createObjectURL(audioBlob);
		const player = new Audio(url);
		player.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
		await player.play();
		const seconds = Number.isFinite(player.duration) ? player.duration : 0;
		handleResidentVoice(seconds);
		return seconds;
	}, [chatResident, handleResidentVoice]);

	const handleSilentReply = useCallback((text) => {
		if (chatResident) residentCommands.current.get(chatResident.id)?.talk(speakingSeconds(stripForSpeech(text)));
	}, [chatResident]);

	const activeSession = sessionId && String(session?.id) === String(sessionId) ? session : null;
	const [objectStates, setObjectStates] = useState([]);
	const [objectStatesSessionId, setObjectStatesSessionId] = useState(null);
	if (activeSession && activeSession.id !== objectStatesSessionId) {
		setObjectStatesSessionId(activeSession.id);
		setObjectStates(activeSession.objectStates ?? []);
	}
	const regionObjectStates = useMemo(() => Object.fromEntries(objectStates
		.filter((entry) => entry.regionId === world?.regionId)
		.map((entry) => [entry.objectId, entry.state])), [objectStates, world?.regionId]);
	const passableObjectIds = useMemo(() => Object.keys(regionObjectStates).filter((objectId) => regionObjectStates[objectId]?.passable), [regionObjectStates]);
	const applyObjectState = useCallback(({ regionId, objectId, state }) => setObjectStates((current) => [
		...current.filter((entry) => entry.regionId !== regionId || entry.objectId !== objectId),
		{ regionId, objectId, state },
	]), []);
	useEffect(() => {
		if (status === 'ready') collisionWorldRef.current?.setPassableObjects(passableObjectIds);
	}, [status, passableObjectIds, collisionWorldRef]);
	const [greetedSessionId, setGreetedSessionId] = useState(null);
	if (status === 'ready' && activeSession && greetedSessionId !== activeSession.id) {
		setGreetedSessionId(activeSession.id);
		const greeter = greetingResident(world?.residents ?? [], activeSession);
		if (greeter) {
			setChatResident(greeter);
			setInvite((current) => (current?.residentId === greeter.id ? null : current));
		}
	}
	const handleThought = useCallback((residentId, line) => setThoughts((current) => ({ ...current, [residentId]: line })), []);
	const handleSpeech = useCallback((residentId, line) => {
		setSpeech((current) => ({ ...current, [residentId]: line }));
		if (line) setThoughts((current) => ({ ...current, [residentId]: null }));
	}, []);
	const getResidentPosition = useCallback((residentId) => residentPositions.current.get(residentId) ?? null, []);
	const updateShimmering = useCallback((shimmeringResidentIds, fakeShimmeringResidentIds) => setSession((current) => current && ({ ...current, shimmeringResidentIds, fakeShimmeringResidentIds })), []);
	const residentConversations = useResidentConversations({
		enabled: status === 'ready',
		paused,
		voiceEnabled,
		worldId,
		sessionId,
		residents: world?.residents,
		residentCommands,
		residentPositions,
		residentVoices,
		getPositions,
		getView: () => playerView.current,
		onSpeech: handleSpeech,
		onShimmeringChange: updateShimmering,
		addToast,
	});
	const { speak: speakAloud, start: startResidentConversation, stop: stopResidentConversation, isBusy: isInResidentConversation, conversationOf: residentConversationOf } = residentConversations;

	// A resident is busy while she talks with someone, is on her way to talk
	// to someone, has someone on the way to talk to her, or is being carried
	// by the creator. Claims map the resident being walked to onto the one
	// walking over.
	const movingResidentId = movingResident?.resident.id ?? null;
	const isResidentBusy = useCallback((residentId) => isInResidentConversation(residentId)
		|| residentId === movingResidentId
		|| creatorWalksRef.current.has(residentId)
		|| residentClaimsRef.current.has(residentId)
		|| [...residentClaimsRef.current.values()].includes(residentId), [isInResidentConversation, movingResidentId]);
	const claimTarget = useCallback((claimerId, target) => {
		if (target === 'user') return claimUser(claimerId);
		const targetId = Number(target);
		if (residentClaimsRef.current.get(targetId) === claimerId) return true;
		if (isResidentBusy(targetId)) return false;
		residentClaimsRef.current.set(targetId, claimerId);
		return true;
	}, [claimUser, isResidentBusy]);
	const releaseTarget = useCallback((claimerId, target) => {
		if (target === 'user') {
			releaseUser(claimerId);
			return;
		}
		const targetId = Number(target);
		if (residentClaimsRef.current.get(targetId) === claimerId) residentClaimsRef.current.delete(targetId);
	}, [releaseUser]);
	const getBusyResidents = useCallback(() => {
		const busy = new Map();
		for (const conversation of residentConversations.conversations) {
			const [first, second] = conversation.residentIds;
			busy.set(first, second);
			busy.set(second, first);
		}
		for (const [targetId, claimerId] of residentClaimsRef.current) {
			busy.set(targetId, claimerId);
			busy.set(claimerId, targetId);
		}
		return [...busy].map(([id, talkingWith]) => ({ id, talkingWith }));
	}, [residentConversations.conversations]);
	const handleSpeak = useCallback(async (residentId, action) => {
		const resident = world?.residents?.find((candidate) => candidate.id === residentId);
		if (!resident) return false;
		try {
			if (action.target === 'user') {
				const response = await api.post(route('worlds.sessions.residents.observations.store', { world: worldId, session: sessionId, resident: residentId }), { line: action.line, expression: action.expression ?? null });
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				setInvite({ residentId, name: resident.assistant.name, key: Date.now() });
				await speakAloud(residentId, action.line, action.pose ?? null, { toUser: true });
				return true;
			}
			const otherId = Number(action.target);
			const response = await api.post(route('worlds.sessions.residents.conversations.store', { world: worldId, session: sessionId, resident: residentId }), { with: otherId, line: action.line, expression: action.expression ?? null });
			if (response.status === 409) return RESIDENT_BUSY;
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const { conversationId } = await response.json();
			await startResidentConversation({ conversationId, starterId: residentId, otherId, line: action.line, pose: action.pose ?? null });
			return true;
		} catch (error) {
			console.error(`[WorldPage] ${resident.assistant.name} could not start talking`, error);
			addToast(`${resident.assistant.name} couldn't start talking (${error.message})`, 'error');
			return false;
		}
	}, [world, worldId, sessionId, speakAloud, startResidentConversation, addToast]);
	useResidentAgency({
		enabled: status === 'ready',
		worldId,
		sessionId,
		residents: world?.residents,
		regionId: world?.regionId,
		layout: world?.layout,
		chatResidentId: chatResident?.id ?? null,
		residentCommands,
		occupiedSpots,
		getPositions,
		getFollowTarget,
		getResidentPosition,
		getUserState,
		getUserBusyWith,
		getBusyResidents,
		claimTarget,
		releaseTarget,
		isBusy: isResidentBusy,
		isPaused: () => pausedRef.current || creatorOpenRef.current,
		onSpeak: handleSpeak,
		onThought: handleThought,
		addToast,
		frozenResidentIds: activeSession?.frozenResidentIds,
	});

	useResidentRoutes({
		enabled: status === 'ready',
		residents: world?.residents,
		regionId: world?.regionId,
		layout: world?.layout,
		chatResidentId: chatResident?.id ?? null,
		residentCommands,
		occupiedSpots,
		getPositions,
		isBusy: isResidentBusy,
		isPaused: () => pausedRef.current || creatorOpenRef.current,
	});

	useEffect(() => {
		if (!chatResident) return;
		const conversation = residentConversationOf(chatResident.id);
		if (conversation) void stopResidentConversation(conversation.id);
		releaseUser(chatResident.id);
	}, [chatResident, residentConversationOf, stopResidentConversation, releaseUser]);

	useEffect(() => {
		if (!invite) return undefined;
		const timer = setTimeout(() => {
			setInvite((current) => (current?.key === invite.key ? null : current));
			releaseUser(invite.residentId);
		}, INVITE_MS);
		return () => clearTimeout(timer);
	}, [invite, releaseUser]);

	useEffect(() => {
		const interval = setInterval(() => {
			const user = getPositions().user;
			const distanceTo = (conversation) => Math.min(...conversation.residentIds.map((residentId) => {
				const position = residentPositions.current.get(residentId);
				return position ? Math.hypot(position.x - user.x, position.z - user.z) : Infinity;
			}));
			const near = user
				? residentConversations.conversations
					.map((conversation) => ({ conversation, distance: distanceTo(conversation) }))
					.filter(({ distance }) => distance <= LISTEN_DISTANCE)
					.sort((a, b) => a.distance - b.distance)[0]?.conversation ?? null
				: null;
			setNearbyConversation((current) => (current?.id === near?.id ? current : near ? { id: near.id, names: near.names } : null));
		}, NEARBY_CONVERSATION_CHECK_MS);
		return () => clearInterval(interval);
	}, [getPositions, residentConversations.conversations]);

	useEffect(() => {
		const keyDown = (event) => {
			if (event.repeat || isTypingTarget(event.target)) return;
			if (event.code === 'Escape') {
				if (observed) setObserved(null);
				return;
			}
			if (event.code !== 'KeyL') return;
			if (observed) setObserved(null);
			else if (nearbyConversation && !chatResident) setObserved(nearbyConversation);
		};
		window.addEventListener('keydown', keyDown);
		return () => window.removeEventListener('keydown', keyDown);
	}, [observed, nearbyConversation, chatResident]);

	const creatorRoute = useCallback((name, params = {}) => route(`worlds.sessions.creator.${name}`, { world: worldId, session: sessionId, ...params }), [worldId, sessionId]);
	const flashArrival = useCallback(() => setFlashKey(Date.now()), []);
	const landPlayer = useCallback((position, facing = null) => {
		playerCommands.current?.teleport(position, facing);
		latestPosition.current = [position.x, position.y, position.z];
		void persistPosition();
		flashArrival();
	}, [persistPosition, flashArrival]);
	const landInZone = useCallback((zoneId) => {
		const point = zoneLanding(world?.layout, zoneId, navigation.current);
		if (!point) {
			addToast('This zone has nowhere to stand', 'error');
			return false;
		}
		landPlayer(point);
		return true;
	}, [world?.layout, landPlayer, addToast]);

	useEffect(() => {
		if (status !== 'ready' || !pendingLanding.current) return undefined;
		const interval = setInterval(() => {
			if (!navigation.current?.isComplete) return;
			clearInterval(interval);
			const zoneId = pendingLanding.current;
			pendingLanding.current = null;
			landInZone(zoneId);
		}, LANDING_POLL_MS);
		return () => clearInterval(interval);
	}, [status, landInZone]);

	useEffect(() => {
		if (status !== 'ready') return;
		playerCommands.current?.setFlying(flying);
	}, [status, flying]);
	useEffect(() => {
		if (status !== 'ready') return;
		playerCommands.current?.setFastWalk(fastWalk);
	}, [status, fastWalk]);

	const placeOf = useCallback((resident) => {
		const position = residentPositions.current.get(resident.id);
		return { regionId: region?.id ?? null, zoneName: position && world?.layout ? zoneAt(world?.layout, position)?.name ?? null : null };
	}, [region?.id, world?.layout]);
	const reactToMove = useCallback(async (resident, kind, from, pose = null, toZoneId = null) => {
		if (from && !from.regionId) return;
		try {
			const response = await api.post(creatorRoute('residents.reaction', { resident: resident.id }), { kind, fromRegionId: from?.regionId ?? null, fromZoneName: from?.zoneName ?? null, poseName: pose?.name ?? null, posture: pose?.posture ?? null, toZoneId });
			const body = await response.json();
			if (!response.ok) throw new Error(body.message || `HTTP ${response.status}`);
			if (!body.line || !residentCommands.current.has(resident.id)) return;
			if (kind === 'summoned' || kind === 'followed') setInvite({ residentId: resident.id, name: resident.assistant.name, key: Date.now() });
			await speakAloud(resident.id, body.line, kind === 'posed' || kind === 'walked' ? null : body.expression?.pose ?? null, { toUser: true });
		} catch (error) {
			console.error(`[WorldPage] ${resident.assistant.name} could not react to what the creator did`, error);
			addToast(`${resident.assistant.name} couldn't react to what you did (${error.message})`, 'error');
		}
	}, [creatorRoute, speakAloud, addToast]);

	const creatorGoTo = useCallback(async ({ regionId, zoneId = null, passageId = null, spawn = false }) => {
		if (!sessionId || travelingRef.current) return false;
		if (!spawn && regionId === region?.id) {
			if (zoneId) {
				if (!landInZone(zoneId)) return false;
			} else {
				const passage = (world?.layout?.passages ?? []).find((candidate) => candidate.id === passageId);
				if (!passage) return false;
				landPlayer(passage.arrival, passage.facing);
			}
			creator.addLogLine(`went to ${zoneId ? (world.layout.zones ?? []).find((zone) => zone.id === zoneId)?.name ?? zoneId : 'a passage'}`);
			creator.close();
			return true;
		}
		travelingRef.current = true;
		setChatResident(null);
		const followerIds = [...residentCommands.current].filter(([, commands]) => commands.isFollowing?.()).map(([residentId]) => residentId);
		const followers = followerIds.map((residentId) => worldData?.residents?.find((resident) => resident.id === residentId)).filter(Boolean).map((resident) => ({ resident, from: placeOf(resident) }));
		try {
			await persistResidentStates();
			latestPosition.current = null;
			const arrival = await creator.run(spawn ? 'went to the world spawn' : 'went to another region', () => api.post(creatorRoute('travel'), spawn ? { spawn: true, followerIds } : { regionId, zoneId, passageId, followerIds }));
			if (!arrival) return false;
			pendingLanding.current = arrival.landInZone;
			creator.close();
			await enterRegion(arrival);
			if (!arrival.landInZone) flashArrival();
			followers.forEach(({ resident, from }) => void reactToMove(resident, 'followed', from));
			return true;
		} catch (error) {
			addToast(error.message || 'Unable to go there', 'error');
			return false;
		} finally {
			travelingRef.current = false;
		}
	}, [sessionId, region?.id, world, worldData?.residents, landInZone, landPlayer, creator, persistResidentStates, creatorRoute, enterRegion, flashArrival, addToast, placeOf, reactToMove]);

	const updateResidentState = useCallback((residentId, state) => setSession((current) => {
		if (!current) return current;
		const residentStates = { ...(current.residentStates ?? {}) };
		if (state === null) delete residentStates[residentId];
		else residentStates[residentId] = state;
		return { ...current, residentStates };
	}), []);
	const moveResidentHere = useCallback((resident, position, facing) => {
		const commands = residentCommands.current.get(resident.id);
		if (commands) commands.teleport(position, facing);
		setArrivals((current) => [...current, { key: `${resident.id}-${Date.now()}`, residentId: resident.id }]);
	}, []);
	const releaseResident = useCallback((resident) => {
		if (chatResidentRef.current?.id === resident.id) closeChat();
		const conversation = residentConversationOf(resident.id);
		if (conversation) void stopResidentConversation(conversation.id);
	}, [closeChat, residentConversationOf, stopResidentConversation]);

	const creatorSummon = useCallback(async (resident, from = null) => {
		const view = playerView.current;
		const foot = playerState.current?.footPosition;
		if (!view || !foot) return false;
		const side = { x: foot.x + Math.cos(view.yaw) * SUMMON_SIDE_METERS, y: foot.y, z: foot.z - Math.sin(view.yaw) * SUMMON_SIDE_METERS };
		const position = navigation.current?.standingPointNear(side) ?? side;
		const facing = Math.atan2(foot.x - position.x, foot.z - position.z);
		releaseResident(resident);
		const done = await creator.run(`summoned ${resident.assistant.name}`, () => api.post(creatorRoute('residents.summon', { resident: resident.id }), { position: { x: position.x, y: position.y, z: position.z }, facing }));
		if (!done) return false;
		const origin = from ?? placeOf(resident);
		updateResidentState(resident.id, { regionId: region?.id, position: { x: position.x, y: position.y, z: position.z }, rotation: { y: facing }, spotId: null, activityId: null, posture: 'standing', exitPosition: null });
		moveResidentHere(resident, position, facing);
		void reactToMove(resident, 'summoned', origin);
		return true;
	}, [creator, creatorRoute, region?.id, releaseResident, updateResidentState, moveResidentHere, placeOf, reactToMove]);

	const creatorSend = useCallback(async (resident, regionId, zoneId, from = null) => {
		const origin = from ?? placeOf(resident);
		const here = regionId === region?.id;
		const point = here ? zoneLanding(world?.layout, zoneId, navigation.current) : null;
		if (here && !point) {
			addToast('This zone has nowhere to stand', 'error');
			return false;
		}
		releaseResident(resident);
		const body = await creator.run(`sent ${resident.assistant.name} to another zone`, () => api.post(creatorRoute('residents.send', { resident: resident.id }), { regionId, zoneId, position: point }));
		if (!body) return false;
		updateResidentState(resident.id, { regionId: body.regionId, position: body.position, rotation: { y: 0 }, spotId: null, activityId: null, posture: 'standing', exitPosition: null });
		if (here) moveResidentHere(resident, body.position, 0);
		void reactToMove(resident, 'sent', origin);
		return true;
	}, [region?.id, world?.layout, releaseResident, creator, creatorRoute, updateResidentState, moveResidentHere, addToast, placeOf, reactToMove]);

	const creatorSendHome = useCallback(async (resident, from = null) => {
		const origin = from ?? placeOf(resident);
		releaseResident(resident);
		const done = await creator.run(`sent ${resident.assistant.name} home`, () => api.delete(creatorRoute('residents.state.destroy', { resident: resident.id })));
		if (!done) return false;
		updateResidentState(resident.id, null);
		if (resident.regionId === region?.id) {
			const home = homeState(resident, world?.layout) ?? (resident.position ? { position: resident.position, rotation: resident.rotation } : null);
			if (home) moveResidentHere(resident, home.position, home.rotation?.y ?? 0);
		}
		void reactToMove(resident, 'sent_home', origin);
		return true;
	}, [releaseResident, creator, creatorRoute, updateResidentState, region?.id, world?.layout, moveResidentHere, placeOf, reactToMove]);

	const creatorFreeze = useCallback(async (resident, frozen) => {
		if (frozen) void residentCommands.current.get(resident.id)?.stop();
		const done = await creator.run(`${frozen ? 'froze' : 'unfroze'} ${resident.assistant.name}`, () => api.put(creatorRoute('residents.frozen.update', { resident: resident.id }), { frozen }));
		if (!done) return false;
		setSession((current) => current && ({ ...current, frozenResidentIds: frozen ? [...new Set([...(current.frozenResidentIds ?? []), resident.id])] : (current.frozenResidentIds ?? []).filter((id) => id !== resident.id) }));
		void reactToMove(resident, frozen ? 'frozen' : 'unfrozen', null);
		return true;
	}, [creator, creatorRoute, reactToMove]);

	const creatorTalkTo = useCallback(async (resident, other) => {
		const commands = residentCommands.current.get(resident.id);
		if (!commands || creatorTalksRef.current.has(resident.id)) return false;
		const target = String(other.id);
		if (!claimTarget(resident.id, target)) {
			addToast(`${other.assistant.name} is busy`, 'error');
			return false;
		}
		creatorTalksRef.current.set(resident.id, other.assistant.name);
		handleThought(resident.id, `Going to talk to ${other.assistant.name}…`);
		void (async () => {
			try {
				const response = await api.post(route('worlds.sessions.residents.observations.store', { world: worldId, session: sessionId, resident: resident.id }), { line: `*Something moves me to go talk to ${other.assistant.name}*` });
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
			} catch (error) {
				console.error(`[WorldPage] could not note that ${resident.assistant.name} went to talk to ${other.assistant.name}`, error);
				addToast(`Could not note that ${resident.assistant.name} went to talk to ${other.assistant.name} (${error.message})`, 'error');
			}
		})();
		const conversation = residentConversationOf(resident.id);
		if (conversation) void stopResidentConversation(conversation.id);
		await commands.stop();
		const opening = creator.run(`sent ${resident.assistant.name} to talk to ${other.assistant.name}`, () => api.post(creatorRoute('residents.opening', { resident: resident.id }), { with: other.id }));
		let openingFailed = false;
		const result = await executeAction({ verb: 'talk_to', target }, {
			commands,
			layout: world?.layout,
			getFollowTarget,
			getResidentPosition,
			onSpeak: async (action) => {
				const line = await opening;
				if (!line) {
					openingFailed = true;
					return false;
				}
				return handleSpeak(resident.id, { ...action, line: line.line, expression: line.expression });
			},
			claimTarget: (claimed) => claimTarget(resident.id, claimed),
			releaseTarget: (claimed) => releaseTarget(resident.id, claimed),
			fromUser: true,
			residentId: resident.id,
			occupiedSpots: occupiedSpots.current,
		});
		creatorTalksRef.current.delete(resident.id);
		if (result.outcome !== 'completed') handleThought(resident.id, null);
		if (result.outcome === 'failed' && !openingFailed) addToast(`${resident.assistant.name} couldn't talk to ${other.assistant.name}: ${result.reason}`, 'error');
		return result.outcome === 'completed';
	}, [claimTarget, releaseTarget, residentConversationOf, stopResidentConversation, creator, creatorRoute, world?.layout, getFollowTarget, getResidentPosition, handleSpeak, handleThought, worldId, sessionId, addToast]);
	const creatorWalkTo = useCallback(async (resident, zone) => {
		const commands = residentCommands.current.get(resident.id);
		if (!commands) {
			addToast(`${resident.assistant.name} has no body loaded to move`, 'error');
			return false;
		}
		if (creatorWalksRef.current.has(resident.id) || creatorTalksRef.current.has(resident.id)) return false;
		creatorWalksRef.current.add(resident.id);
		const from = placeOf(resident);
		releaseResident(resident);
		await commands.stop();
		creator.addLogLine(`sent ${resident.assistant.name} walking to ${zone.name}`);
		handleThought(resident.id, `Going to ${zone.name}…`);
		void reactToMove(resident, 'walked', from, null, zone.id);
		const result = await executeAction({ verb: 'go_to', target: zone.id }, { commands, layout: world?.layout, getFollowTarget, fromUser: true, residentId: resident.id, occupiedSpots: occupiedSpots.current });
		creatorWalksRef.current.delete(resident.id);
		handleThought(resident.id, null);
		if (result.outcome === 'failed') addToast(`${resident.assistant.name} couldn't go to ${zone.name}: ${result.reason}`, 'error');
		return result.outcome === 'completed';
	}, [placeOf, releaseResident, creator, handleThought, reactToMove, world?.layout, getFollowTarget, addToast]);
	const openResidentMenu = useCallback((residentId, point) => {
		setResidentMenu({ residentId, point, busyWith: busyOthers(getBusyResidents(), residentId), goingToTalkTo: creatorTalksRef.current.get(residentId) ?? null });
	}, [getBusyResidents]);
	const clearPickedResident = useCallback(() => setPickedResidentId(null), []);
	const handleResidentClick = useCallback((residentId, point) => {
		setPickedResidentId(residentId);
		if (creator.unlocked) openResidentMenu(residentId, point);
	}, [creator.unlocked, openResidentMenu]);
	const loadResidentConversations = useCallback(async (resident) => {
		const response = await api.get(route('conversations.index', { assistant: resident.assistant.id }));
		if (!response.ok) throw new Error(`Unable to load conversations with ${resident.assistant.name}`);
		const conversations = await response.json();
		return conversations
			.filter((conversation) => conversation.world_session_id === null || conversation.world_session_id === Number(sessionId))
			.map((conversation) => ({ id: conversation.id, title: conversation.title, updatedAt: conversation.updated_at, current: conversation.world_session_id !== null }));
	}, [sessionId]);
	const switchResidentConversation = useCallback((resident, conversationId) => void creator.run(
		`switched to another conversation with ${resident.assistant.name}`,
		() => api.put(creatorRoute('residents.conversation.update', { resident: resident.id }), { conversationId }),
	), [creator, creatorRoute]);
	const closeResidentMenu = useCallback(() => setResidentMenu(null), []);
	const startResidentMove = useCallback((resident) => {
		if (!residentCommands.current.has(resident.id)) {
			addToast(`${resident.assistant.name} has no body loaded to move`, 'error');
			return;
		}
		releaseResident(resident);
		setMovingResident({ resident, regionId: region?.id });
	}, [releaseResident, region?.id, addToast]);
	const cancelResidentMove = useCallback(() => setMovingResident(null), []);
	const placeMovingResident = useCallback(async (position, origin) => {
		const { resident } = movingResident;
		setMovingResident(null);
		const spot = { x: position.x, y: position.y, z: position.z };
		const done = await creator.run(`moved ${resident.assistant.name}`, () => api.post(creatorRoute('residents.summon', { resident: resident.id }), { position: spot, facing: origin.facing }));
		if (!done) {
			residentCommands.current.get(resident.id)?.teleport(origin.position, origin.facing);
			return;
		}
		updateResidentState(resident.id, { regionId: region?.id, position: spot, rotation: { y: origin.facing }, spotId: null, activityId: null, posture: 'standing', exitPosition: null });
		void reactToMove(resident, 'moved', { regionId: region?.id ?? null, zoneName: world?.layout ? zoneAt(world?.layout, origin.position)?.name ?? null : null });
	}, [movingResident, creator, creatorRoute, region?.id, world?.layout, updateResidentState, reactToMove]);

	const observedConversation = observed ? residentConversations.conversations.find((conversation) => conversation.id === observed.id) ?? null : null;
	const residentNames = new Map((world?.residents ?? []).map((resident) => [resident.id, resident.assistant.name]));
	const isRequestedSessionLoaded = sessionId ? activeSession !== null : session === null;
	const player = usePlayerActivities({
		world,
		worldId,
		sessionId,
		location,
		focusedObject,
		occupiedSpots,
		playerState,
		playerCommands,
		residentPositions,
		residentCommands,
		collisionWorldRef,
		chatResident,
		actionSender,
		addToast,
		onInventory: applyInventory,
		onLearnedFacts: applyLearnedFacts,
		onNarration: showNarration,
		inventory,
		onTalkToVendor: talkToVendor,
		objectStates: regionObjectStates,
		onObjectState: applyObjectState,
	});
	const openBlockingObject = player.cardView ? null : player.bumpInto;
	const creatorContext = {
		worldId,
		sessionId,
		regionId: region?.id ?? null,
		residents: worldData?.residents ?? [],
		thoughts,
		getPlayerPosition: () => playerState.current?.footPosition ?? null,
		flying, setFlying, fastWalk, setFastWalk, showZones, setShowZones,
		route: creatorRoute,
		goTo: creatorGoTo,
		summon: creatorSummon,
		send: creatorSend,
		sendHome: creatorSendHome,
		freeze: creatorFreeze,
		applyInventory,
		applyLearnedFacts,
		forgetFact,
		applyObjectState,
	};
	const hasZones = (world?.layout?.zones?.length ?? 0) > 0;
	const readoutText = location?.zone
		? [world?.name, location.zone.name, hasMultipleFloors ? location.floor?.name : null].filter(Boolean).join(' · ')
		: world?.name;
	const [lastCardKey, setLastCardKey] = useState(null);
	if (player.cardKey && player.cardKey !== lastCardKey) setLastCardKey(player.cardKey);
	const postureHint = player.activity?.kind === 'resting' ? 'SPACE — GET UP' : movement === 'crouching' ? 'Q — STAND UP' : null;

	const explorationEnabled = status === 'ready' && !paused && !pendingPassage && !inventoryOpen && !learnedOpen && !questLogOpen && !handoverRequest && !player.purchase && !quests.ending && !questOfferOpen && !receivedMadeItem && !creator.open;
	if (movingResident && (!explorationEnabled || chatResident || movingResident.regionId !== region?.id)) setMovingResident(null);
	const menuResident = residentMenu ? world?.residents?.find((resident) => resident.id === residentMenu.residentId) ?? null : null;
	const residentPortrait = (residentId) => creator.overview?.residents?.find((resident) => resident.id === residentId)?.portraitUrl ?? null;

	if (status === 'error') return <div className="flex h-full items-center justify-center bg-bg-0"><button className="button-primary" onClick={exit}>RETURN TO WORLDS</button></div>;
	if (!world || !isRequestedSessionLoaded) return <div className="flex h-full items-center justify-center bg-bg-0 text-fg-3 text-sm tracking-[0.1em]">LOADING WORLD...</div>;

	return (
		<div className="flex h-full min-h-0 overflow-hidden bg-black">
			<div className="relative flex-1 min-w-0">
				{observed && !chatResident && (
					<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
						<ConversationObserverPanel key={observed.id} worldId={worldId} sessionId={sessionId} conversationId={observed.id} names={observed.names} liveLines={observedConversation?.lines ?? []} residentNames={residentNames} active={observedConversation !== null} onStop={() => void stopResidentConversation(observed.id)} onClose={() => setObserved(null)} />
					</div>
				)}
				{invite && !chatResident && (
					<div className="absolute left-1/2 top-5 z-20 -translate-x-1/2 border border-accent bg-bg-0/90 px-4 py-2 text-accent text-[0.7rem] tracking-[0.1em]">
						{invite.name.toUpperCase()} IS TALKING TO YOU — C TO ANSWER
					</div>
				)}
				{chatResident && (
					<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
						<WorldChat world={world} resident={chatResident} onClose={closeChat} addToast={addToast} onPoseTrigger={setActivePose} worldSessionId={sessionId} getPositions={getPositions} getResidentPosture={getResidentPosture} getResidentState={getResidentState} getUserState={getUserState} getOccupiedSpots={getOccupiedSpots} getStackedSpots={getStackedSpots} onVoiceAudio={playResidentVoice} onSilentReply={handleSilentReply} onAction={handleChatAction} actionSender={actionSender} inventory={inventory} onInventory={applyInventory} onLearnedFacts={applyLearnedFacts} onHandoverRequest={setHandoverRequest} questOffer={questOffer} onQuestOffer={setQuestOffer} onOpenQuestOffer={() => setQuestOfferOpen(true)} openingLine={chatOpeningLine?.residentId === chatResident.id ? chatOpeningLine : null} />
					</div>
				)}
				{chatResident && conversationRange === 'warning' && (
					<div className="absolute left-1/2 top-5 z-20 -translate-x-1/2 border border-line-1 bg-bg-0/90 px-4 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em]">
						YOU ARE WALKING AWAY FROM {chatResident.assistant.name.toUpperCase()}
					</div>
				)}
				<WorldTrackPlayer trackUrl={world.trackUrl} isActive={status === 'ready' && !paused} voiceUntil={voiceUntil} />
				<WorldScene key={`${world.id}:${world.regionId}:${world.environmentUrl}:${sessionId ?? 'default'}`} world={world} initialFacing={arrivalFacing} linkedPassageIds={linkedPassageIds} onEnterPassage={requestPassage} explorationEnabled={explorationEnabled} paused={paused || creator.open} showZones={showZones} arrivals={arrivals} onArrivalDone={(key) => setArrivals((current) => current.filter((arrival) => arrival.key !== key))} onResidentVoice={handleResidentVoice} onReady={handleWorldReady} onError={handleWorldError} onResidentChange={setNearbyResident} onInteract={openChat} activePose={activePose} initialPosition={activeSession?.position} onPlayerPositionChange={handlePlayerPositionChange} residentPositions={residentPositions} residentVoices={residentVoices} activeResidentId={chatResident?.id ?? null} onEndConversation={closeChat} playerView={playerView} offscreenIndicator={offscreenIndicator} onFloorMaps={setFloorMaps} navigation={navigation} residentCommands={residentCommands} occupiedSpots={occupiedSpots} residentStates={activeSession?.residentStates ?? {}} thoughts={thoughts} speech={speech} playerState={playerState} playerCommands={playerCommands} collisionWorldRef={collisionWorldRef} onMovementChange={setMovement} onGetUpIntent={player.getUp} onMoveIntent={player.cancel} onLocationChange={handleLocationChange} focusLabelRef={focusLabelRef} focusedObjectId={focusedObject?.id ?? null} nearbyObjectIds={nearbyObjectIds} onFocusChange={setFocusedObject} onNearbyChange={setNearbyObjectIds} watchedObjectId={player.cardObjectId} onWatchedOutOfReach={player.closeCard} statsRef={performanceStats} residentDetails={residentDetails} shimmeringResidentIds={activeSession?.shimmeringResidentIds} fakeShimmeringResidentIds={activeSession?.fakeShimmeringResidentIds} onBlockedByObject={openBlockingObject} onResidentClick={explorationEnabled && !chatResident && !movingResident ? handleResidentClick : null} pickedResidentId={pickedResidentId} onPickedOutOfRange={clearPickedResident} movingResidentId={movingResidentId} onPlaceResident={placeMovingResident} onCancelResidentMove={cancelResidentMove} />
				{status === 'ready' && <WorldMap layout={world.layout} floorMaps={floorMaps} playerView={playerView} residents={world.residents} residentPositions={residentPositions} activeResidentId={chatResident?.id ?? null} expanded={mapExpanded} onClose={() => setMapExpanded(false)} header={<div className="flex flex-col items-end gap-1.5"><ControlsLegend hasZones={hasZones} hasInventory={!!sessionId} />{hasZones && readoutText && <LocationReadout text={readoutText} />}{sessionId && <CreditsReadout credits={inventory?.credits} />}{sessionId && <QuestTracker runs={quests.runs} />}{quests.notice && <BeatNotice key={quests.notice.key} notice={quests.notice} onDone={quests.dismissNotice} />}</div>} />}
				{status === 'ready' && (
					<>
						<SwimOverlay active={movement === 'swimming'} />
						<FocusPrompt object={focusedObject} labelRef={focusLabelRef} hidden={player.cardView !== null} />
						{titleCard && <ZoneTitleCard key={titleCard.key} zoneName={titleCard.zoneName} contextLine={titleCard.contextLine} onDone={() => setTitleCard(null)} />}
						<InspectCard key={player.cardKey ?? lastCardKey ?? 'closed'} card={player.cardView} highlightedIndex={player.highlightedIndex} onHighlight={player.setHighlightedIndex} onChoose={(index) => void player.chooseRow(index)} attemptRow={player.attemptRow} onAttemptSubmit={player.submitAttempt} onAttemptCancel={player.cancelAttempt} />
						{player.activity && player.activity.kind !== 'resting' && (
							<ActivityProgress key={player.activity.key} activityName={player.activity.activity.name} durationMs={player.activityMs} cancelled={player.activity.cancelled} paused={paused} onComplete={player.complete} onFinished={player.finish} />
						)}
						<div className="pointer-events-none absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3">
							<ActionLine entries={player.hudEntries} onExpire={player.expireEntry} />
							<PostureHint hint={postureHint} />
							{movingResident && <PostureHint hint="CLICK — PLACE" />}
							{movingResident && <PostureHint hint="ESC — CANCEL" />}
						</div>
					</>
				)}
				{chatResident && <OffscreenIndicator ref={offscreenIndicator} name={chatResident.assistant.name} />}
				{narration && <NarrationCard key={narration.key} title={narration.title} narration={narration.narration} succeeded={narration.succeeded} changes={narration.changes} onDone={() => setNarration(null)} />}
				{learnedOpen && <LearnedFactsPanel knownFacts={knownFacts} onClose={() => setLearnedOpen(false)} />}
				{questLogOpen && <QuestLogPanel runs={quests.runs} campaigns={quests.campaigns} onAbandon={abandonQuest} onRetry={(runId) => void quests.retryEnding(runId)} onShowEnding={(ending) => { setQuestLogOpen(false); quests.showEnding(ending); }} onClose={() => setQuestLogOpen(false)} />}
				{quests.ending && !handoverRequest && <EndingCard key={quests.ending.key} ending={quests.ending} reward={quests.ending.runId ? quests.runs.find((run) => run.id === quests.ending.runId)?.reward ?? null : null} onRetry={quests.ending.runId ? () => { void quests.retryEnding(quests.ending.runId); quests.dismissEnding(); } : null} onClose={quests.dismissEnding} />}
				{inventoryOpen && <InventoryPanel worldId={worldId} sessionId={sessionId} inventory={inventory} busyItemId={busyItemId} onExamine={examineItem} onUse={tryItem} onClose={() => setInventoryOpen(false)} />}
				{player.purchase && !handoverRequest && <HandoverRequestConfirm key={player.purchase.id} request={player.purchase} isAnswering={false} label="A PURCHASE" verb="charges you" confirmLabel="PAY" declineLabel="CANCEL" onAccept={player.confirmPurchase} onDecline={player.cancelPurchase} />}
				{questOffer && questOfferOpen && !handoverRequest && <QuestOfferCard key={questOffer.id} offer={questOffer} isAnswering={isAnsweringOffer} onAccept={() => void answerQuestOffer(true)} onDecline={() => void answerQuestOffer(false)} />}
				{receivedMadeItem && !inventoryOpen && !handoverRequest && <MadeItemCard key={receivedMadeItem.itemId} item={receivedMadeItem} onKeep={dismissReceivedMadeItem} />}
				{handoverRequest && <HandoverRequestConfirm request={handoverRequest} isAnswering={isAnsweringRequest} onAccept={() => void answerHandoverRequest(true)} onDecline={() => void answerHandoverRequest(false)} />}
				{pendingPassage && <PassageConfirm fromRegionName={region.name} toRegionName={pendingPassage.toRegionName} onConfirm={() => passageActionsRef.current.confirm()} onCancel={() => passageActionsRef.current.cancel()} />}
				<PauseOverlay paused={paused} onResume={() => setPaused(false)} onExit={exit} />
				<CreatorArrivalFlash flashKey={flashKey} />
				{menuResident && creator.unlocked && explorationEnabled && !chatResident && (
					<CreatorResidentMenu
						resident={{ name: menuResident.assistant.name }}
						others={world.residents.filter((resident) => resident.id !== menuResident.id).map((resident) => ({ resident: { id: resident.id, name: resident.assistant.name, portraitUrl: residentPortrait(resident.id) }, busy: residentMenu.busyWith.has(resident.id), busyWith: world.residents.find((candidate) => candidate.id === residentMenu.busyWith.get(resident.id))?.assistant.name ?? null }))}
						poses={menuResident.assistant.poses}
						zones={zoneTree(world.layout?.zones ?? [])}
						point={residentMenu.point}
						goingToTalkTo={residentMenu.goingToTalkTo}
						onTalkTo={(otherId) => void creatorTalkTo(menuResident, world.residents.find((resident) => resident.id === otherId))}
						loadConversations={() => loadResidentConversations(menuResident)}
						onSwitchConversation={(conversationId) => switchResidentConversation(menuResident, conversationId)}
						onPose={(pose) => {
							addToast(`${menuResident.assistant.name} plays ${pose.name} (${pose.posture})`, 'info');
							void residentCommands.current.get(menuResident.id)?.pose(pose.name, pose.posture);
							void reactToMove(menuResident, 'posed', null, { name: pose.name, posture: pose.posture ?? 'standing' });
						}}
						onGoTo={(zone) => void creatorWalkTo(menuResident, zone)}
						onMoveTo={() => startResidentMove(menuResident)}
						frozen={activeSession?.frozenResidentIds?.includes(menuResident.id) ?? false}
						onSendHome={() => void creatorSendHome(menuResident)}
						onFreeze={(frozen) => void creatorFreeze(menuResident, frozen)}
						onOpenInCreatorMenu={() => creator.openResident(menuResident.id)}
						onClose={closeResidentMenu}
					/>
				)}
				{sessionId && <CreatorMenu creator={creator} sessionTitle={activeSession?.title ?? ''} context={creatorContext} keyHandlerRef={creatorKeyHandler} />}
				<div className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden transition-opacity duration-700 ${status !== 'ready' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
					{world.cardImageUrl && (
						<img src={world.cardImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover object-top scale-105 blur-sm brightness-[0.35]" />
					)}
					<div className="absolute inset-0 bg-bg-0/60" />
					<span className="relative text-fg-2 text-sm tracking-[0.12em] animate-fade-in">INITIALIZING {world.name.toUpperCase()}...</span>
				</div>
				{showPerformance && <div className="absolute right-5 top-20 z-10"><PerformanceOverlay statsRef={performanceStats} /></div>}
				<div className="absolute left-5 top-5 z-10 flex items-center gap-3">
					<button type="button" onClick={exit} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">EXIT WORLD</button>
					{status === 'ready' && <button type="button" onClick={() => setPaused(true)} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">P — PAUSE</button>}
					{status === 'ready' && <button type="button" onClick={toggleVoice} aria-pressed={voiceEnabled} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">O — VOICE {voiceEnabled ? 'ON' : 'OFF'}</button>}
					{chatResident && (
						<>
							<button type="button" onClick={() => void runResidentAction(chatResident, { verb: 'follow' }, { reason: 'direct control' })} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">F — FOLLOW ME</button>
							<button type="button" onClick={() => void runResidentAction(chatResident, { verb: 'stop' }, { reason: 'direct control' })} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">X — STOP</button>
						</>
					)}
					{nearbyResident && !chatResident && <button type="button" onClick={() => openChat(nearbyResident)} className="button-primary text-[0.7rem]">C — CHAT WITH {nearbyResident.assistant.name.toUpperCase()}</button>}
					{nearbyConversation && !chatResident && !observed && <button type="button" onClick={() => setObserved(nearbyConversation)} className="border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1">L — LISTEN IN ON {nearbyConversation.names.join(' & ').toUpperCase()}</button>}
				</div>
			</div>
		</div>
	);
}
