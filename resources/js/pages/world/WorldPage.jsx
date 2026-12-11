import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { playRecording } from '../../utils/speech.js';
import useCreatorMenu from '../../hooks/world/useCreatorMenu.js';
import useCreatorResidents from '../../hooks/world/useCreatorResidents.js';
import useCurrentWorld from '../../hooks/world/useCurrentWorld.js';
import useInventory from '../../hooks/world/useInventory.js';
import useKnownFacts from '../../hooks/world/useKnownFacts.js';
import useLiveWorld from '../../hooks/world/useLiveWorld.js';
import useOverhearing from '../../hooks/world/useOverhearing.js';
import { usePlayerActivities } from '../../hooks/world/usePlayerActivities.js';
import useQuests from '../../hooks/world/useQuests.js';
import useResidentActions from '../../hooks/world/useResidentActions.js';
import { useResidentAgency } from '../../hooks/world/useResidentAgency.js';
import useResidentChat from '../../hooks/world/useResidentChat.js';
import { useResidentRoutes } from '../../hooks/world/useResidentRoutes.js';
import useResidentTalks from '../../hooks/world/useResidentTalks.js';
import { useKeyShortcuts } from '../../hooks/world/useWorldKeys.js';
import useWorldSaving from '../../hooks/world/useWorldSaving.js';
import useWorldTravel from '../../hooks/world/useWorldTravel.js';
import WorldChat from '../../components/world/WorldChat.jsx';
import WorldScene from '../../components/world/WorldScene.jsx';
import { contextLineFor } from '../../components/world/activities/activityCard.js';
import WorldTrackPlayer from '../../components/world/audio/WorldTrackPlayer.jsx';
import { readVoiceEnabled, storeVoiceEnabled } from '../../components/world/audio/worldVoice.js';
import CreatorArrivalFlash from '../../components/world/creator/CreatorArrivalFlash.jsx';
import CreatorMenu from '../../components/world/creator/CreatorMenu.jsx';
import CreatorResidentMenu from '../../components/world/creator/CreatorResidentMenu.jsx';
import ResidentPlacer from '../../components/world/creator/ResidentPlacer.jsx';
import ArrivalRing from '../../components/world/environment/ArrivalRing.jsx';
import OffscreenIndicator from '../../components/world/environment/OffscreenIndicator.jsx';
import ZoneOverlay from '../../components/world/environment/ZoneOverlay.jsx';
import ActionLine from '../../components/world/hud/ActionLine.jsx';
import ActivityProgress from '../../components/world/hud/ActivityProgress.jsx';
import ControlsLegend from '../../components/world/hud/ControlsLegend.jsx';
import CreditsReadout from '../../components/world/hud/CreditsReadout.jsx';
import FocusPrompt from '../../components/world/hud/FocusPrompt.jsx';
import HandoverRequestConfirm from '../../components/world/hud/HandoverRequestConfirm.jsx';
import InspectCard from '../../components/world/hud/InspectCard.jsx';
import InventoryPanel from '../../components/world/hud/InventoryPanel.jsx';
import LearnedFactsPanel from '../../components/world/hud/LearnedFactsPanel.jsx';
import LocationReadout from '../../components/world/hud/LocationReadout.jsx';
import MadeItemCard from '../../components/world/hud/MadeItemCard.jsx';
import NarrationCard from '../../components/world/hud/NarrationCard.jsx';
import PassageConfirm from '../../components/world/hud/PassageConfirm.jsx';
import PauseOverlay from '../../components/world/hud/PauseOverlay.jsx';
import PerformanceOverlay from '../../components/world/hud/PerformanceOverlay.jsx';
import PostureHint from '../../components/world/hud/PostureHint.jsx';
import SwimOverlay from '../../components/world/hud/SwimOverlay.jsx';
import ZoneTitleCard from '../../components/world/hud/ZoneTitleCard.jsx';
import { changeLines } from '../../components/world/inventory/inventoryChanges.js';
import WorldMap from '../../components/world/map/WorldMap.jsx';
import TalkTargetTracker from '../../components/world/navigation/TalkTargetTracker.jsx';
import WorldPlayer from '../../components/world/navigation/WorldPlayer.jsx';
import { KEY_PRIORITY } from '../../components/world/navigation/worldKeys.js';
import { zoneTree } from '../../components/world/navigation/worldLocation.js';
import BeatNotice from '../../components/world/quests/BeatNotice.jsx';
import EndingCard from '../../components/world/quests/EndingCard.jsx';
import QuestLogPanel from '../../components/world/quests/QuestLogPanel.jsx';
import QuestOfferCard from '../../components/world/quests/QuestOfferCard.jsx';
import QuestTracker from '../../components/world/quests/QuestTracker.jsx';
import ConversationObserverPanel from '../../components/world/residents/ConversationObserverPanel.jsx';
import ResidentClickPicker from '../../components/world/residents/ResidentClickPicker.jsx';
import WorldResidents from '../../components/world/residents/WorldResidents.jsx';
import { greetingResident } from '../../components/world/residents/greetOnArrival.js';

const DIRECT_CONTROL = { reason: 'direct control' };

function HudCornerButton({ className = '', ...props }) {
	return <button type="button" className={`border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1 ${className}`} {...props} />;
}

function TopNotice({ children, className = 'border-line-1 text-fg-2' }) {
	return <div className={`absolute left-1/2 top-5 z-20 -translate-x-1/2 border bg-bg-0/90 px-4 py-2 text-[0.7rem] tracking-[0.1em] ${className}`}>{children}</div>;
}

/** The world's picture over the scene until it has loaded. */
function LoadingCover({ world, isShown }) {
	return (
		<div className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden transition-opacity duration-700 ${isShown ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
			{world.cardImageUrl && <img src={world.cardImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover object-top scale-105 blur-sm brightness-[0.35]" />}
			<div className="absolute inset-0 bg-bg-0/60" />
			<span className="relative text-fg-2 text-sm tracking-[0.12em] animate-fade-in">INITIALIZING {world.name.toUpperCase()}...</span>
		</div>
	);
}

/** The creator's commands over the resident they clicked. */
function ClickedResidentMenu({ resident, world, session, creator, creatorResidents }) {
	const { point, busyWith, goingToTalkTo } = creatorResidents.menu;
	const residentOf = (residentId) => world.residents.find((candidate) => candidate.id === residentId);
	const portraitOf = (residentId) => creator.overview?.residents?.find((candidate) => candidate.id === residentId)?.portraitUrl ?? null;
	const others = world.residents.filter((candidate) => candidate !== resident).map(({ id, assistant }) => ({
		resident: { id, name: assistant.name, portraitUrl: portraitOf(id) },
		busy: busyWith.has(id),
		busyWith: residentOf(busyWith.get(id))?.assistant.name ?? null,
	}));

	return (
		<CreatorResidentMenu
			resident={{ name: resident.assistant.name }}
			others={others}
			poses={resident.assistant.poses}
			zones={zoneTree(world.layout?.zones ?? [])}
			point={point}
			frozen={session?.frozenResidentIds?.includes(resident.id) ?? false}
			goingToTalkTo={goingToTalkTo}
			onTalkTo={(otherId) => void creatorResidents.talkTo(resident, residentOf(otherId))}
			loadConversations={() => creatorResidents.loadConversations(resident)}
			onSwitchConversation={(conversationId) => void creatorResidents.switchConversation(resident, conversationId)}
			onPose={(pose) => creatorResidents.strikePose(resident, pose)}
			onGoTo={(zone) => void creatorResidents.walkTo(resident, zone)}
			onMoveTo={() => creatorResidents.startMoving(resident)}
			onSendHome={() => void creatorResidents.sendHome(resident)}
			onFreeze={(frozen) => void creatorResidents.freeze(resident, frozen)}
			onOpenInCreatorMenu={() => creator.openResident(resident.id)}
			onClose={creatorResidents.closeMenu}
		/>
	);
}

/** The zone and floor the player is in, and the title card of a zone they just walked into. */
function usePlayerLocation({ layout, onZoneChange }) {
	const [location, setLocation] = useState(null);
	const [titleCard, setTitleCard] = useState(null);

	const handleLocationChange = ({ floor, zone, zoneChain, announce }) => {
		setLocation({ floor, zone, zoneChain });
		if (zone?.id !== location?.zone?.id) onZoneChange();
		if (announce && zone) setTitleCard({ key: crypto.randomUUID(), zoneName: zone.name, contextLine: contextLineFor(layout, zone) });
	};

	return { location, forgetLocation: () => setLocation(null), handleLocationChange, titleCard, dismissTitleCard: () => setTitleCard(null) };
}

/** Walking around a world: everything that goes on in it, and the screens the player opens over it. */
export default function WorldPage() {
	const { worldId } = useParams();
	const [searchParams] = useSearchParams();
	const sessionId = searchParams.get('session');
	const navigate = useNavigate();
	const { addToast, setHidePortrait } = useOutletContext();
	const exit = useCallback(() => navigate(`/worlds/${worldId}/sessions`), [navigate, worldId]);

	const [paused, setPaused] = useState(false);
	const [openPanel, setOpenPanel] = useState(null);
	const [isMapOpen, setIsMapOpen] = useState(false);
	const [floorMaps, setFloorMaps] = useState([]);
	const [narration, setNarration] = useState(null);
	const [voiceEnabled, setVoiceEnabled] = useState(readVoiceEnabled);
	const [voiceUntil, setVoiceUntil] = useState(0);
	const [showPerformance, setShowPerformance] = useState(false);
	const [flying, setFlying] = useState(false);
	const [fastWalk, setFastWalk] = useState(false);
	const [showZones, setShowZones] = useState(false);
	const [movement, setMovement] = useState('walking');
	const [focusedObject, setFocusedObject] = useState(null);
	const [nearbyResident, setNearbyResident] = useState(null);
	const [pickedResidentId, setPickedResidentId] = useState(null);
	const [greetedSessionId, setGreetedSessionId] = useState(null);
	const [lastCardKey, setLastCardKey] = useState('closed');
	const performanceStats = useRef(null);
	const offscreenIndicator = useRef(null);
	const focusLabel = useRef(null);

	const { world, region, session, status, arrivalFacing, objectStates, residentNames, allResidents, isSessionLoaded, enterRegion, handleReady, handleSceneError, setShimmering, setFrozen, setResidentState, applyObjectState } = useCurrentWorld({ worldId, sessionId, addToast });
	const layout = world?.layout;
	const isReady = status === 'ready';
	const live = useLiveWorld(layout);
	const saving = useWorldSaving({ worldId, sessionId, live, onSessionGone: exit });
	const { location, forgetLocation, handleLocationChange, titleCard, dismissTitleCard } = usePlayerLocation({
		layout,
		// Quests hear zone crossings from saved positions, which otherwise save only every ten seconds.
		onZoneChange: () => void saving.savePlayer(),
	});

	const showNarration = (title, body) => setNarration({ key: Date.now(), title, narration: body.narration, succeeded: body.succeeded ?? true, changes: changeLines(body.changes) });
	const { knownFacts, applyLearnedFacts, forgetFact } = useKnownFacts(worldId, sessionId, addToast);
	const { inventory, applyInventory, examineItem, tryItem, busyItemId, receivedMadeItem, dismissReceivedMadeItem } = useInventory({ worldId, sessionId, addToast, onNarration: showNarration, onLearnedFacts: applyLearnedFacts });
	const quests = useQuests(worldId, sessionId, addToast, applyInventory);
	const creator = useCreatorMenu({ worldId, sessionId, initiallyUnlocked: Boolean(session?.creatorUnlocked), addToast });

	const clearTheWayForChat = useCallback(() => {
		setPickedResidentId(null);
		setIsMapOpen(false);
	}, []);
	const chat = useResidentChat({ worldId, sessionId, live, addToast, onOpen: clearTheWayForChat, onInventory: applyInventory, onQuestRun: quests.applyRun });
	const isChatting = chat.resident !== null;
	const chatResidentId = chat.resident?.id ?? null;
	const talks = useResidentTalks({ enabled: isReady, paused, voiceEnabled, worldId, sessionId, residents: world?.residents, live, chatResident: chat.resident, onShimmeringChange: setShimmering, addToast });
	const overhearing = useOverhearing({ live, conversations: talks.conversations, isChatting });
	const creatorResidents = useCreatorResidents({ worldId, sessionId, world, live, talks, chat, creator, setResidentState, setFrozen, addToast });
	const travel = useWorldTravel({ worldId, sessionId, world, region, isReady, live, saving, chat, creator, creatorResidents, enterRegion, onLeaveRegion: forgetLocation, addToast });

	const isFrozen = paused || creator.open;
	const autonomy = { enabled: isReady, paused: isFrozen, residents: world?.residents, regionId: world?.regionId, layout, chatResidentId, live };
	useResidentAgency({ ...autonomy, worldId, sessionId, talks, addToast, frozenResidentIds: session?.frozenResidentIds });
	useResidentRoutes({ ...autonomy, isBusy: talks.isBusy });
	const act = useResidentActions({ worldId, sessionId, world, live, addToast });
	const player = usePlayerActivities({
		world, worldId, sessionId, location, focusedObject, objectStates, residentNames, inventory, live, chat,
		onInventory: applyInventory, onLearnedFacts: applyLearnedFacts, onNarration: showNarration, onObjectState: applyObjectState, addToast,
	});

	useEffect(() => {
		setHidePortrait(true);
		return () => setHidePortrait(false);
	}, [setHidePortrait]);

	if (player.cardKey && player.cardKey !== lastCardKey) setLastCardKey(player.cardKey);
	if (isReady && session && session.id !== greetedSessionId) {
		setGreetedSessionId(session.id);
		const greeter = greetingResident(world.residents, session);
		if (greeter) chat.open(greeter);
	}

	const isInterrupted = [paused, travel.pendingPassage, openPanel, chat.handoverRequest, player.purchase, quests.ending, chat.isQuestOfferOpen, receivedMadeItem, creator.open].some(Boolean);
	const isExploring = isReady && !isInterrupted;
	const { movingResident } = creatorResidents;
	if (movingResident && (!isExploring || isChatting)) creatorResidents.stopMoving();

	const togglePause = () => {
		// The button that paused the world would otherwise still hold the focus, and take the next Space or Enter.
		if (!paused) document.activeElement?.blur();
		setPaused(!paused);
	};
	const toggleVoice = () => {
		storeVoiceEnabled(!voiceEnabled);
		setVoiceEnabled(!voiceEnabled);
	};
	const lowerMusicFor = (seconds) => setVoiceUntil((current) => Math.max(current, Date.now() + seconds * 1000));
	const playVoice = async (residentId, audio) => {
		const secondsInWorld = await live.residentVoices.current.get(residentId)?.(audio);
		if (secondsInWorld) return secondsInWorld;
		const { duration } = await playRecording(audio);
		const seconds = Number.isFinite(duration) ? duration : 0;
		lowerMusicFor(seconds);
		return seconds;
	};
	const talkWith = (resident) => {
		chat.open(resident);
		live.residentCommands.current.get(resident.id)?.greet();
	};
	const askToFollow = () => void act(chat.resident, { verb: 'follow' }, DIRECT_CONTROL);
	const askToStop = () => void act(chat.resident, { verb: 'stop' }, DIRECT_CONTROL);
	const pickResident = (residentId, point) => {
		setPickedResidentId(residentId);
		if (creator.unlocked) creatorResidents.openMenu(residentId, point);
	};
	/** What Escape leaves, one thing at a press: moving a resident, then the map, then listening in, then the chat. */
	const closeNearest = () => {
		if (movingResident) return creatorResidents.stopMoving;
		if (isMapOpen) return () => setIsMapOpen(false);
		if (overhearing.observed) return overhearing.stopListening;
		return isChatting ? chat.close : null;
	};

	useKeyShortcuts({
		pause: !travel.pendingPassage && togglePause,
		creator: sessionId && !travel.pendingPassage && creator.toggle,
	}, { priority: KEY_PRIORITY.page });
	useKeyShortcuts({
		inventory: sessionId && (() => setOpenPanel('inventory')),
		learnedFacts: sessionId && (() => setOpenPanel('learnedFacts')),
		questLog: sessionId && (() => setOpenPanel('questLog')),
		map: () => setIsMapOpen(!isMapOpen),
		performance: () => setShowPerformance(!showPerformance),
		voice: toggleVoice,
		chat: nearbyResident && !isChatting && (() => talkWith(nearbyResident)),
		follow: isChatting && askToFollow,
		stop: isChatting && askToStop,
		listenIn: overhearing.observed ? overhearing.stopListening : overhearing.nearby && overhearing.listenIn,
		close: closeNearest(),
	});

	if (status === 'error') return <div className="flex h-full items-center justify-center bg-bg-0"><button className="button-primary" onClick={exit}>RETURN TO WORLDS</button></div>;
	if (!world || !isSessionLoaded) return <div className="flex h-full items-center justify-center bg-bg-0 text-fg-3 text-sm tracking-[0.1em]">LOADING WORLD...</div>;

	const hasZones = (layout?.zones?.length ?? 0) > 0;
	const hasMultipleFloors = (layout?.floors?.length ?? 0) > 1;
	const placeName = [world.name, location?.zone?.name, location?.zone && hasMultipleFloors && location.floor?.name].filter(Boolean).join(' · ');
	const postureHint = player.activity?.kind === 'resting' ? 'SPACE — GET UP' : movement === 'crouching' ? 'Q — STAND UP' : null;
	const closePanel = () => setOpenPanel(null);
	const menuResident = world.residents.find((resident) => resident.id === creatorResidents.menu?.residentId);
	const creatorContext = {
		regionId: region.id,
		residents: allResidents,
		thoughts: talks.thoughts,
		getPlayerPosition: () => live.playerState.current?.footPosition ?? null,
		flying, setFlying, fastWalk, setFastWalk, showZones, setShowZones,
		goTo: travel.goTo,
		summon: creatorResidents.summon,
		send: creatorResidents.send,
		sendHome: creatorResidents.sendHome,
		freeze: creatorResidents.freeze,
		applyInventory, applyLearnedFacts, forgetFact, applyObjectState,
	};
	const mapHeader = (
		<div className="flex flex-col items-end gap-1.5">
			<ControlsLegend hasZones={hasZones} hasInventory={sessionId !== null} />
			{hasZones && <LocationReadout text={placeName} />}
			{sessionId && <CreditsReadout credits={inventory?.credits} />}
			{sessionId && <QuestTracker runs={quests.runs} />}
			{quests.notice && <BeatNotice key={quests.notice.key} notice={quests.notice} onDone={quests.dismissNotice} />}
		</div>
	);

	return (
		<div className="relative h-full min-h-0 overflow-hidden bg-black">
			<WorldScene key={`${world.id}:${world.regionId}:${world.environmentUrl}:${sessionId ?? 'default'}`} world={world} live={live} objectStates={objectStates} paused={isFrozen} statsRef={performanceStats} onReady={handleReady} onError={handleSceneError} onFloorMaps={setFloorMaps}>
				{(environment) => (
					<>
						<WorldPlayer
							world={world}
							environment={environment}
							live={live}
							startPosition={session?.position}
							startFacing={arrivalFacing}
							enabled={isExploring}
							flying={flying}
							fastWalk={fastWalk}
							activities={player}
							focusedObjectId={focusedObject?.id ?? null}
							focusLabelRef={focusLabel}
							onPositionChange={saving.setPlayerPosition}
							onMovementChange={setMovement}
							onLocationChange={handleLocationChange}
							onEnterPassage={travel.requestPassage}
							onFocusChange={setFocusedObject}
						/>
						<WorldResidents world={world} environment={environment} live={live} session={session} isPaused={isFrozen} chatResidentId={chatResidentId} thoughts={talks.thoughts} speech={talks.speech} offscreenIndicatorRef={offscreenIndicator} onVoice={lowerMusicFor} />
						<TalkTargetTracker residents={world.residents} live={live} enabled={isExploring && !isChatting} pickedResidentId={pickedResidentId} onChange={setNearbyResident} onPickedOutOfRange={() => setPickedResidentId(null)} />
						{isExploring && !isChatting && !movingResident && <ResidentClickPicker residentPositions={live.residentPositions} onResidentClick={pickResident} />}
						{movingResident && <ResidentPlacer key={movingResident.id} residentId={movingResident.id} live={live} onPlace={creatorResidents.placeMovingResident} />}
						<ArrivalRing arrivals={creatorResidents.arrivals} residentPositions={live.residentPositions} onDone={creatorResidents.finishArrival} />
						{showZones && <ZoneOverlay layout={layout} />}
					</>
				)}
			</WorldScene>
			<WorldTrackPlayer trackUrl={world.trackUrl} isActive={isReady && !paused} voiceUntil={voiceUntil} />

			{isChatting && (
				<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
					<WorldChat key={chatResidentId} world={world} sessionId={sessionId} live={live} chat={chat} inventory={inventory} onInventory={applyInventory} onLearnedFacts={applyLearnedFacts} onAction={(action, text) => void act(chat.resident, action, { narration: text })} onPlayVoice={playVoice} addToast={addToast} />
				</div>
			)}
			{isChatting && <OffscreenIndicator ref={offscreenIndicator} name={chat.resident.assistant.name} />}
			{chat.isWalkingAway && <TopNotice>YOU ARE WALKING AWAY FROM {chat.resident.assistant.name.toUpperCase()}</TopNotice>}
			{talks.invite && !isChatting && <TopNotice className="border-accent text-accent">{talks.invite.name.toUpperCase()} IS TALKING TO YOU — C TO ANSWER</TopNotice>}
			{overhearing.observed && (
				<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
					<ConversationObserverPanel key={overhearing.observed.id} worldId={worldId} sessionId={sessionId} conversationId={overhearing.observed.id} names={overhearing.observed.names} liveLines={overhearing.observedConversation?.lines ?? []} residentNames={residentNames} active={overhearing.observedConversation !== null} onStop={() => void talks.stopConversation(overhearing.observed.id)} onClose={overhearing.stopListening} />
				</div>
			)}

			{isReady && (
				<>
					<WorldMap layout={layout} floorMaps={floorMaps} playerView={live.playerView} residents={world.residents} residentPositions={live.residentPositions} activeResidentId={chatResidentId} expanded={isMapOpen} onClose={() => setIsMapOpen(false)} header={mapHeader} />
					<SwimOverlay active={movement === 'swimming'} />
					<FocusPrompt object={focusedObject} labelRef={focusLabel} hidden={player.cardView !== null} />
					{titleCard && !isMapOpen && <ZoneTitleCard key={titleCard.key} zoneName={titleCard.zoneName} contextLine={titleCard.contextLine} onDone={dismissTitleCard} />}
					<InspectCard key={player.cardKey ?? lastCardKey} card={player.cardView} highlightedIndex={player.highlightedIndex} onHighlight={player.highlight} onChoose={(index) => void player.chooseRow(index)} attemptRow={player.attemptRow} onAttemptSubmit={player.submitAttempt} onAttemptCancel={player.cancelAttempt} />
					{player.activity && player.activity.kind !== 'resting' && <ActivityProgress key={player.activity.key} activityName={player.activity.activity.name} durationMs={player.activityMs} cancelled={player.activity.cancelled} paused={paused} onComplete={player.complete} onFinished={player.finish} />}
					<div className="pointer-events-none absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3">
						<ActionLine entries={player.hudEntries} onExpire={player.expireEntry} />
						<PostureHint hint={postureHint} />
						{movingResident && <PostureHint hint="CLICK — PLACE" />}
						{movingResident && <PostureHint hint="ESC — CANCEL" />}
					</div>
				</>
			)}

			{narration && <NarrationCard key={narration.key} title={narration.title} narration={narration.narration} succeeded={narration.succeeded} changes={narration.changes} onDone={() => setNarration(null)} />}
			{openPanel === 'inventory' && <InventoryPanel worldId={worldId} sessionId={sessionId} inventory={inventory} busyItemId={busyItemId} onExamine={examineItem} onUse={tryItem} onClose={closePanel} />}
			{openPanel === 'learnedFacts' && <LearnedFactsPanel knownFacts={knownFacts} onClose={closePanel} />}
			{openPanel === 'questLog' && <QuestLogPanel runs={quests.runs} campaigns={quests.campaigns} onAbandon={quests.abandon} onRetry={(runId) => void quests.retryEnding(runId)} onShowEnding={(ending) => { closePanel(); quests.showEnding(ending); }} onClose={closePanel} />}
			{chat.handoverRequest ? (
				<HandoverRequestConfirm request={chat.handoverRequest} isAnswering={chat.isAnswering} onAccept={() => void chat.answerHandoverRequest(true)} onDecline={() => void chat.answerHandoverRequest(false)} />
			) : (
				<>
					{quests.ending && <EndingCard key={quests.ending.key} ending={quests.ending} reward={quests.runs.find((run) => run.id === quests.ending.runId)?.reward ?? null} onRetry={quests.ending.runId ? () => { void quests.retryEnding(quests.ending.runId); quests.dismissEnding(); } : null} onClose={quests.dismissEnding} />}
					{player.purchase && <HandoverRequestConfirm key={player.purchase.id} request={player.purchase} isAnswering={false} label="A PURCHASE" verb="charges you" confirmLabel="PAY" declineLabel="CANCEL" onAccept={() => void player.confirmPurchase()} onDecline={player.cancelPurchase} />}
					{chat.isQuestOfferOpen && <QuestOfferCard key={chat.questOffer.id} offer={chat.questOffer} isAnswering={chat.isAnswering} onAccept={() => void chat.answerQuestOffer(true)} onDecline={() => void chat.answerQuestOffer(false)} />}
					{receivedMadeItem && openPanel !== 'inventory' && <MadeItemCard key={receivedMadeItem.itemId} item={receivedMadeItem} onKeep={dismissReceivedMadeItem} />}
				</>
			)}
			{travel.pendingPassage && <PassageConfirm fromRegionName={region.name} toRegionName={travel.pendingPassage.toRegionName} onConfirm={() => void travel.confirmPassage()} onCancel={travel.cancelPassage} />}
			<PauseOverlay paused={paused} onResume={togglePause} onExit={exit} />
			<CreatorArrivalFlash flashKey={travel.flashKey} />
			{menuResident && creator.unlocked && isExploring && !isChatting && <ClickedResidentMenu resident={menuResident} world={world} session={session} creator={creator} creatorResidents={creatorResidents} />}
			{sessionId && <CreatorMenu creator={creator} sessionTitle={session?.title ?? ''} context={creatorContext} />}
			<LoadingCover world={world} isShown={!isReady} />
			{showPerformance && <div className="absolute right-5 top-20 z-10"><PerformanceOverlay statsRef={performanceStats} /></div>}

			<div className="absolute left-5 top-5 z-10 flex items-center gap-3">
				<HudCornerButton onClick={exit}>EXIT WORLD</HudCornerButton>
				{isReady && <HudCornerButton onClick={togglePause}>P — PAUSE</HudCornerButton>}
				{isReady && <HudCornerButton onClick={toggleVoice} aria-pressed={voiceEnabled}>O — VOICE {voiceEnabled ? 'ON' : 'OFF'}</HudCornerButton>}
				{isChatting && <HudCornerButton onClick={askToFollow}>F — FOLLOW ME</HudCornerButton>}
				{isChatting && <HudCornerButton onClick={askToStop}>X — STOP</HudCornerButton>}
				{nearbyResident && !isChatting && <button type="button" onClick={() => talkWith(nearbyResident)} className="button-primary text-[0.7rem]">C — CHAT WITH {nearbyResident.assistant.name.toUpperCase()}</button>}
				{overhearing.nearby && !overhearing.observed && <HudCornerButton onClick={overhearing.listenIn}>L — LISTEN IN ON {overhearing.nearby.names.join(' & ').toUpperCase()}</HudCornerButton>}
			</div>
		</div>
	);
}
