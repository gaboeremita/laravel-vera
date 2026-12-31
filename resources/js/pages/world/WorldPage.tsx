import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { playRecording } from '../../utils/speech.ts';
import useCreatorMenu from '../../hooks/world/useCreatorMenu.ts';
import useCreatorResidents from '../../hooks/world/useCreatorResidents.ts';
import useCurrentWorld from '../../hooks/world/useCurrentWorld.ts';
import useInventory from '../../hooks/world/useInventory.ts';
import useKnownFacts from '../../hooks/world/useKnownFacts.ts';
import useLiveWorld from '../../hooks/world/useLiveWorld.ts';
import useOverhearing from '../../hooks/world/useOverhearing.ts';
import { usePlayerActivities } from '../../hooks/world/usePlayerActivities.ts';
import useQuests from '../../hooks/world/useQuests.ts';
import useResidentActions from '../../hooks/world/useResidentActions.ts';
import { useResidentAgency } from '../../hooks/world/useResidentAgency.ts';
import useResidentChat from '../../hooks/world/useResidentChat.ts';
import { useResidentRoutes } from '../../hooks/world/useResidentRoutes.ts';
import useResidentTalks from '../../hooks/world/useResidentTalks.ts';
import { useKeyShortcuts } from '../../hooks/world/useWorldKeys.ts';
import useWorldSaving from '../../hooks/world/useWorldSaving.ts';
import useWorldTravel from '../../hooks/world/useWorldTravel.ts';
import WorldChat from '../../components/world/WorldChat.tsx';
import WorldScene from '../../components/world/WorldScene.tsx';
import { contextLineFor } from '../../components/world/activities/activityCard.ts';
import WorldTrackPlayer from '../../components/world/audio/WorldTrackPlayer.tsx';
import { readVoiceEnabled, storeVoiceEnabled } from '../../components/world/audio/worldVoice.ts';
import CreatorMenu from '../../components/world/creator/CreatorMenu.tsx';
import CreatorResidentMenu from '../../components/world/creator/CreatorResidentMenu.tsx';
import ResidentPlacer from '../../components/world/creator/ResidentPlacer.tsx';
import ArrivalRing from '../../components/world/environment/ArrivalRing.tsx';
import OffscreenIndicator from '../../components/world/environment/OffscreenIndicator.tsx';
import ZoneOverlay from '../../components/world/environment/ZoneOverlay.tsx';
import ActionLine from '../../components/world/hud/ActionLine.tsx';
import ActivityProgress from '../../components/world/hud/ActivityProgress.tsx';
import ControlsLegend from '../../components/world/hud/ControlsLegend.tsx';
import CreditsReadout from '../../components/world/hud/CreditsReadout.tsx';
import FocusPrompt from '../../components/world/hud/FocusPrompt.tsx';
import HandoverRequestConfirm from '../../components/world/hud/HandoverRequestConfirm.tsx';
import InspectCard from '../../components/world/hud/InspectCard.tsx';
import InventoryPanel from '../../components/world/hud/InventoryPanel.tsx';
import LearnedFactsPanel from '../../components/world/hud/LearnedFactsPanel.tsx';
import LocationReadout from '../../components/world/hud/LocationReadout.tsx';
import MadeItemCard from '../../components/world/hud/MadeItemCard.tsx';
import NarrationCard from '../../components/world/hud/NarrationCard.tsx';
import PassageConfirm from '../../components/world/hud/PassageConfirm.tsx';
import PauseOverlay from '../../components/world/hud/PauseOverlay.tsx';
import PerformanceOverlay from '../../components/world/hud/PerformanceOverlay.tsx';
import PostureHint from '../../components/world/hud/PostureHint.tsx';
import SwimOverlay from '../../components/world/hud/SwimOverlay.tsx';
import ZoneTitleCard from '../../components/world/hud/ZoneTitleCard.tsx';
import { changeLines } from '../../components/world/inventory/inventoryChanges.ts';
import WorldMap from '../../components/world/map/WorldMap.tsx';
import TalkTargetTracker from '../../components/world/navigation/TalkTargetTracker.tsx';
import WorldPlayer from '../../components/world/navigation/WorldPlayer.tsx';
import { KEY_PRIORITY } from '../../components/world/navigation/worldKeys.ts';
import { zoneTree } from '../../components/world/navigation/worldLocation.ts';
import BeatNotice from '../../components/world/quests/BeatNotice.tsx';
import EndingCard from '../../components/world/quests/EndingCard.tsx';
import QuestLogPanel from '../../components/world/quests/QuestLogPanel.tsx';
import QuestOfferCard from '../../components/world/quests/QuestOfferCard.tsx';
import QuestTracker from '../../components/world/quests/QuestTracker.tsx';
import ConversationObserverPanel from '../../components/world/residents/ConversationObserverPanel.tsx';
import ResidentClickPicker from '../../components/world/residents/ResidentClickPicker.tsx';
import WorldResidents from '../../components/world/residents/WorldResidents.tsx';
import { greetingResident } from '../../components/world/residents/greetOnArrival.ts';
import type { CreatorContext } from '../../components/world/creator/creatorContext.ts';
import type { PerformanceStats } from '../../components/world/environment/PerformanceProbe.tsx';
import type { ShownFloorMap } from '../../components/world/navigation/floorMaps.ts';
import type { MovementMode } from '../../components/world/navigation/playerMotion.ts';
import type { CreatorMenuState } from '../../hooks/world/useCreatorMenu.ts';
import type { CreatorResidents, ResidentMenu, ScreenPoint } from '../../hooks/world/useCreatorResidents.ts';
import type { PlayerLocation } from '../../hooks/world/usePlayerActivities.ts';
import type { LayoutContext } from '../../layouts/AuthenticatedLayout.tsx';
import type { CurrentWorld, Narration, RegionLayout, Resident, WorldObject, WorldSession } from '../../types/world.ts';

const DIRECT_CONTROL = { reason: 'direct control' };

/** What came of something the player tried, as its card shows it. */
interface ShownNarration extends Pick<Narration, 'narration' | 'succeeded'> {
	key: number;
	title: string;
	changes: string[];
}

function HudCornerButton({ className = '', ...props }: ComponentProps<'button'>) {
	return <button type="button" className={`border border-line-1 bg-bg-0/90 px-3 py-2 text-fg-2 text-[0.7rem] tracking-[0.1em] hover:text-fg-1 ${className}`} {...props} />;
}

function TopNotice({ children, className = 'border-line-1 text-fg-2' }: { children: ReactNode; className?: string }) {
	return <div className={`absolute left-1/2 top-5 z-20 -translate-x-1/2 border bg-bg-0/90 px-4 py-2 text-[0.7rem] tracking-[0.1em] ${className}`}>{children}</div>;
}

/** The world's picture over the scene until it has loaded. */
function LoadingCover({ world, isShown }: { world: CurrentWorld; isShown: boolean }) {
	return (
		<div className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden transition-opacity duration-700 ${isShown ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
			{world.cardImageUrl && <img src={world.cardImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover object-top scale-105 blur-sm brightness-[0.35]" />}
			<div className="absolute inset-0 bg-bg-0/60" />
			<span className="relative text-fg-2 text-sm tracking-[0.12em] animate-fade-in">INITIALIZING {world.name.toUpperCase()}...</span>
		</div>
	);
}

interface ClickedResidentMenuProps {
	menu: ResidentMenu;
	resident: Resident;
	world: CurrentWorld;
	session: WorldSession | null;
	creator: CreatorMenuState;
	creatorResidents: CreatorResidents;
}

/** The creator's commands over the resident they clicked. */
function ClickedResidentMenu({ menu, resident, world, session, creator, creatorResidents }: ClickedResidentMenuProps) {
	const { point, busyWith, goingToTalkTo } = menu;
	const residentOf = (residentId: number | undefined) => world.residents.find((candidate) => candidate.id === residentId);
	const portraitOf = (residentId: number) => creator.overview?.residents.find((candidate) => candidate.id === residentId)?.portraitUrl ?? null;
	const others = world.residents.filter((candidate) => candidate !== resident).map(({ id, assistant }) => ({
		resident: { id, name: assistant.name, portraitUrl: portraitOf(id) },
		busy: busyWith.has(id),
		busyWith: residentOf(busyWith.get(id))?.assistant.name ?? null,
	}));

	const talkTo = (otherId: number) => {
		const other = residentOf(otherId);
		if (other) void creatorResidents.talkTo(resident, other);
	};

	return (
		<CreatorResidentMenu
			resident={{ name: resident.assistant.name }}
			others={others}
			poses={resident.assistant.poses}
			zones={zoneTree(world.layout.zones)}
			point={point}
			frozen={session?.frozenResidentIds.includes(resident.id) ?? false}
			goingToTalkTo={goingToTalkTo}
			onTalkTo={talkTo}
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

interface PlayerLocationOptions {
	layout: RegionLayout | undefined;
	onZoneChange: () => void;
}

/** The zone and floor the player is in, and the title card of a zone they just walked into. */
function usePlayerLocation({ layout, onZoneChange }: PlayerLocationOptions) {
	const [location, setLocation] = useState<PlayerLocation | null>(null);
	const [titleCard, setTitleCard] = useState<{ key: string; zoneName: string; contextLine: string } | null>(null);

	const handleLocationChange = (entered: PlayerLocation) => {
		const { zone, announce } = entered;
		setLocation(entered);
		if (zone?.id !== location?.zone?.id) onZoneChange();
		if (announce && zone && layout) setTitleCard({ key: crypto.randomUUID(), zoneName: zone.name, contextLine: contextLineFor(layout, zone) });
	};

	return { location, forgetLocation: () => setLocation(null), handleLocationChange, titleCard, dismissTitleCard: () => setTitleCard(null) };
}

/** Walking around a world: everything that goes on in it, and the screens the player opens over it. */
export default function WorldPage() {
	const { worldId } = useParams() as { worldId: string };
	const [searchParams] = useSearchParams();
	const sessionId = searchParams.get('session');
	const navigate = useNavigate();
	const { addToast, setHidePortrait } = useOutletContext<LayoutContext>();
	const exit = useCallback(() => void navigate(`/worlds/${worldId}/sessions`), [navigate, worldId]);

	const [paused, setPaused] = useState(false);
	const [openPanel, setOpenPanel] = useState<'inventory' | 'learnedFacts' | 'questLog' | null>(null);
	const [isMapOpen, setIsMapOpen] = useState(false);
	const [floorMaps, setFloorMaps] = useState<ShownFloorMap[]>([]);
	const [narration, setNarration] = useState<ShownNarration | null>(null);
	const [voiceEnabled, setVoiceEnabled] = useState(readVoiceEnabled);
	const [voiceUntil, setVoiceUntil] = useState(0);
	const [showPerformance, setShowPerformance] = useState(false);
	const [flying, setFlying] = useState(false);
	const [fastWalk, setFastWalk] = useState(false);
	const [showZones, setShowZones] = useState(false);
	const [movement, setMovement] = useState<MovementMode>('walking');
	const [focusedObject, setFocusedObject] = useState<WorldObject | null>(null);
	const [nearbyResident, setNearbyResident] = useState<Resident | null>(null);
	const [pickedResidentId, setPickedResidentId] = useState<number | null>(null);
	const [greetedSessionId, setGreetedSessionId] = useState<number | null>(null);
	const [lastCardKey, setLastCardKey] = useState('closed');
	const performanceStats = useRef<PerformanceStats>(null);
	const offscreenIndicator = useRef<HTMLDivElement>(null);
	const focusLabel = useRef<HTMLDivElement>(null);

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

	const showNarration = (title: string, body: Narration) => setNarration({ key: Date.now(), title, narration: body.narration, succeeded: body.succeeded, changes: changeLines(body.changes) });
	const { knownFacts, applyLearnedFacts, forgetFact } = useKnownFacts(worldId, sessionId, addToast);
	const { inventory, applyInventory, examineItem, tryItem, busyItemId, receivedMadeItem, dismissReceivedMadeItem } = useInventory({ worldId, sessionId, addToast, onNarration: showNarration, onLearnedFacts: applyLearnedFacts });
	const quests = useQuests(worldId, sessionId, addToast, applyInventory);
	const creator = useCreatorMenu({ worldId, sessionId, initiallyUnlocked: Boolean(session?.creatorUnlocked), addToast });

	const clearTheWayForChat = useCallback(() => {
		setPickedResidentId(null);
		setIsMapOpen(false);
	}, []);
	const chat = useResidentChat({ worldId, sessionId, live, addToast, onOpen: clearTheWayForChat, onInventory: applyInventory, onQuestRun: quests.applyRun });
	const chatResident = chat.resident;
	const isChatting = chatResident !== null;
	const chatResidentId = chatResident?.id ?? null;
	const talks = useResidentTalks({ enabled: isReady, paused, voiceEnabled, worldId, sessionId, residents: world?.residents, live, chatResident, onShimmeringChange: setShimmering, addToast });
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
	if (isReady && world && session && session.id !== greetedSessionId) {
		setGreetedSessionId(session.id);
		const greeter = greetingResident(world.residents, session);
		if (greeter) chat.open(greeter);
	}

	const hasSession = Boolean(sessionId);
	const isInterrupted = [paused, travel.pendingPassage, openPanel, chat.handoverRequest, player.purchase, quests.ending, chat.isQuestOfferOpen, receivedMadeItem, creator.open].some(Boolean);
	const isExploring = isReady && !isInterrupted;
	const { movingResident } = creatorResidents;
	const { observed } = overhearing;
	const { ending } = quests;
	if (movingResident && (!isExploring || isChatting)) creatorResidents.stopMoving();

	const togglePause = () => {
		// The button that paused the world would otherwise still hold the focus, and take the next Space or Enter.
		if (!paused && document.activeElement instanceof HTMLElement) document.activeElement.blur();
		setPaused(!paused);
	};
	const toggleVoice = () => {
		storeVoiceEnabled(!voiceEnabled);
		setVoiceEnabled(!voiceEnabled);
	};
	const lowerMusicFor = (seconds: number) => setVoiceUntil((current) => Math.max(current, Date.now() + seconds * 1000));
	const playVoice = async (residentId: number, audio: Blob) => {
		const secondsInWorld = await live.residentVoices.current.get(residentId)?.(audio);
		if (secondsInWorld) return secondsInWorld;
		const { duration } = await playRecording(audio);
		const seconds = Number.isFinite(duration) ? duration : 0;
		lowerMusicFor(seconds);
		return seconds;
	};
	const talkWith = (resident: Resident) => {
		chat.open(resident);
		live.residentCommands.current.get(resident.id)?.greet();
	};
	const askTo = (verb: 'follow' | 'stop') => { if (chatResident) void act(chatResident, { verb }, DIRECT_CONTROL); };
	const askToFollow = () => askTo('follow');
	const askToStop = () => askTo('stop');
	const pickResident = (residentId: number, point: ScreenPoint) => {
		setPickedResidentId(residentId);
		if (creator.unlocked) creatorResidents.openMenu(residentId, point);
	};
	/** What Escape leaves, one thing at a press: moving a resident, then the map, then listening in, then the chat. */
	const closeNearest = () => {
		if (movingResident) return creatorResidents.stopMoving;
		if (isMapOpen) return () => setIsMapOpen(false);
		if (observed) return overhearing.stopListening;
		return isChatting ? chat.close : null;
	};

	useKeyShortcuts({
		pause: !travel.pendingPassage && togglePause,
		creator: hasSession && !travel.pendingPassage && creator.toggle,
	}, { priority: KEY_PRIORITY.page });
	useKeyShortcuts({
		inventory: hasSession && (() => setOpenPanel('inventory')),
		learnedFacts: hasSession && (() => setOpenPanel('learnedFacts')),
		questLog: hasSession && (() => setOpenPanel('questLog')),
		map: () => setIsMapOpen(!isMapOpen),
		performance: () => setShowPerformance(!showPerformance),
		voice: toggleVoice,
		chat: nearbyResident && !isChatting && (() => talkWith(nearbyResident)),
		follow: isChatting && askToFollow,
		stop: isChatting && askToStop,
		listenIn: observed ? overhearing.stopListening : overhearing.nearby && overhearing.listenIn,
		close: closeNearest(),
	});

	if (status === 'error') return <div className="flex h-full items-center justify-center bg-bg-0"><button className="button-primary" onClick={exit}>RETURN TO WORLDS</button></div>;
	if (!world || !region || !isSessionLoaded) return <div className="flex h-full items-center justify-center bg-bg-0 text-fg-3 text-sm tracking-[0.1em]">LOADING WORLD...</div>;

	const hasZones = world.layout.zones.length > 0;
	const hasMultipleFloors = world.layout.floors.length > 1;
	const placeName = [world.name, location?.zone?.name, location?.zone && hasMultipleFloors && location.floor?.name].filter(Boolean).join(' · ');
	const postureHint = player.activity?.kind === 'resting' ? 'SPACE — GET UP' : movement === 'crouching' ? 'Q — STAND UP' : null;
	const endedRunId = ending?.runId;
	const endedRun = quests.runs.filter((run) => run.status !== 'available').find((run) => run.id === endedRunId);
	const closePanel = () => setOpenPanel(null);
	const menuResident = world.residents.find((resident) => resident.id === creatorResidents.menu?.residentId);
	const creatorContext: CreatorContext = {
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

			{chatResident && sessionId && (
				<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
					<WorldChat key={chatResidentId} world={world} sessionId={sessionId} resident={chatResident} live={live} chat={chat} inventory={inventory} onInventory={applyInventory} onLearnedFacts={applyLearnedFacts} onAction={(action, text) => void act(chatResident, action, { narration: text })} onPlayVoice={playVoice} addToast={addToast} />
				</div>
			)}
			{chatResident && <OffscreenIndicator ref={offscreenIndicator} name={chatResident.assistant.name} />}
			{chat.isWalkingAway && chatResident && <TopNotice>YOU ARE WALKING AWAY FROM {chatResident.assistant.name.toUpperCase()}</TopNotice>}
			{talks.invite && !isChatting && <TopNotice className="border-accent text-accent">{talks.invite.name.toUpperCase()} IS TALKING TO YOU — C TO ANSWER</TopNotice>}
			{observed && sessionId && (
				<div className="absolute left-5 top-16 bottom-5 z-20 w-[min(26rem,40%)] min-w-72">
					<ConversationObserverPanel key={observed.id} worldId={worldId} sessionId={sessionId} conversationId={observed.id} names={observed.names} liveLines={overhearing.observedConversation?.lines ?? []} residentNames={residentNames} active={overhearing.observedConversation !== null} onStop={() => void talks.stopConversation(observed.id)} onClose={overhearing.stopListening} />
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
			{openPanel === 'inventory' && sessionId && <InventoryPanel worldId={worldId} sessionId={sessionId} inventory={inventory} busyItemId={busyItemId} onExamine={examineItem} onUse={tryItem} onClose={closePanel} />}
			{openPanel === 'learnedFacts' && <LearnedFactsPanel knownFacts={knownFacts} onClose={closePanel} />}
			{openPanel === 'questLog' && <QuestLogPanel runs={quests.runs} campaigns={quests.campaigns} onAbandon={quests.abandon} onRetry={(runId) => void quests.retryEnding(runId)} onShowEnding={(ending) => { closePanel(); quests.showEnding(ending); }} onClose={closePanel} />}
			{chat.handoverRequest ? (
				<HandoverRequestConfirm request={chat.handoverRequest} isAnswering={chat.isAnswering} onAccept={() => void chat.answerHandoverRequest(true)} onDecline={() => void chat.answerHandoverRequest(false)} />
			) : (
				<>
					{ending && <EndingCard key={ending.key} ending={ending} reward={endedRun?.reward ?? null} onRetry={endedRunId ? () => { void quests.retryEnding(endedRunId); quests.dismissEnding(); } : null} onClose={quests.dismissEnding} />}
					{player.purchase && <HandoverRequestConfirm key={player.purchase.id} request={player.purchase} isAnswering={false} label="A PURCHASE" verb="charges you" confirmLabel="PAY" declineLabel="CANCEL" onAccept={() => void player.confirmPurchase()} onDecline={player.cancelPurchase} />}
					{chat.isQuestOfferOpen && chat.questOffer && <QuestOfferCard key={chat.questOffer.id} offer={chat.questOffer} isAnswering={chat.isAnswering} onAccept={() => void chat.answerQuestOffer(true)} onDecline={() => void chat.answerQuestOffer(false)} />}
					{receivedMadeItem && openPanel !== 'inventory' && <MadeItemCard key={receivedMadeItem.itemId} item={receivedMadeItem} onKeep={dismissReceivedMadeItem} />}
				</>
			)}
			{travel.pendingPassage && <PassageConfirm fromRegionName={region.name} toRegionName={travel.pendingPassage.toRegionName} onConfirm={() => void travel.confirmPassage()} onCancel={travel.cancelPassage} />}
			<PauseOverlay paused={paused} onResume={togglePause} onExit={exit} />
			{travel.flashKey !== null && <div key={travel.flashKey} className="hud-flash pointer-events-none absolute inset-0 z-30 bg-accent" />}
			{creatorResidents.menu && menuResident && creator.unlocked && isExploring && !isChatting && <ClickedResidentMenu menu={creatorResidents.menu} resident={menuResident} world={world} session={session} creator={creator} creatorResidents={creatorResidents} />}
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
				{overhearing.nearby && !observed && <HudCornerButton onClick={overhearing.listenIn}>L — LISTEN IN ON {overhearing.nearby.names.join(' & ').toUpperCase()}</HudCornerButton>}
			</div>
		</div>
	);
}
