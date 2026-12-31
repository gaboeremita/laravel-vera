import type { AssistantBody } from '../utils/assistantBody.ts';
import type { SentimentDefinition } from '../utils/sentiments.ts';
import type { RegionPassages } from '../utils/world/passages.ts';
import type { ExpressionWeight, Posture } from './assistants.ts';

export interface Point {
	x: number;
	y: number;
	z: number;
}

/** A point of the ground, on whatever floor. */
export type GroundPoint = Pick<Point, 'x' | 'z'>;

/** The corners of an area seen from above, as x and z. */
export type Outline = [x: number, z: number][];

/** A posture held on a seat, a bed or a lounger. */
export type RestingPosture = 'sitting' | 'lying' | 'reclining';

/** Something that can be done at a spot or anywhere in a zone. One without a posture is done standing. */
export interface Activity {
	id: string;
	name: string;
	posture: RestingPosture | null;
	pose: string | null;
}

export interface Floor {
	id: string;
	name: string;
	minY: number;
	maxY: number;
}

export interface Zone {
	id: string;
	name: string;
	description: string;
	floorId: string | null;
	parentId: string | null;
	private: boolean;
	secret: boolean;
	accessTags: string[];
	outline: Outline;
	minY: number;
	maxY: number;
	entry: Point;
	activities: Activity[];
}

/** A place of an object where up to `capacity` bodies do its activities. */
export interface Spot {
	id: string;
	position: Point;
	facing: number;
	approach: Point;
	activities: Activity[];
	capacity: number;
}

export interface WorldObject {
	id: string;
	name: string;
	description: string;
	position: Point;
	zoneId: string | null;
	spots: Spot[];
}

export interface Passage {
	id: string;
	name: string;
	position: Point;
	facing: number;
	radius: number;
	arrival: Point;
	zoneId: string | null;
}

/** What the server read from the markers of a region's environment file. */
export interface RegionLayout {
	floors: Floor[];
	zones: Zone[];
	objects: WorldObject[];
	passages: Passage[];
}

/** What a session changed about an object, by the name conditions use for it. */
export type ObjectState = Record<string, unknown>;

/** Where the player's eyes are and which way they look. */
export interface PlayerView extends Point {
	yaw: number;
}

/** Whoever holds a spot: a resident, by their id, or the user. */
export type SpotHolder = number | 'user';

/** Who holds each spot, by the spot's id, in the order they took it. */
export type OccupiedSpots = Map<string, SpotHolder[]>;

export interface ZoneAccess {
	tags: string[];
	zones: string[];
}

/** A stop of a resident's route: a place or thing, a spot and what they do there, or a point. */
export interface RouteStop {
	target?: string;
	activity?: string;
	point?: Point;
	pause?: number;
}

/** How long a resident waits between decisions, in seconds. */
export interface DecisionPace {
	min: number;
	max: number;
}

export interface BehaviorSettings {
	radius?: number;
	homeSpot?: { spotId: string; activityId: string };
	route?: RouteStop[];
	area?: string[];
	decisionSeconds?: DecisionPace;
	greetOnArrival?: boolean;
	makesItemsAt?: string[];
}

export type ResidentBehavior = 'stationary' | 'roam' | 'autonomous' | 'route';

export interface ResidentAssistant {
	id: number;
	name: string;
	kind: 'assistant' | 'npc';
	body: AssistantBody;
	vrmUrl: string | null;
	vrmLodUrl: string | null;
	hovers: boolean;
	shimmers: boolean;
	openingMessage: string | null;
	poses: ResidentPose[];
}

/** A turn of a body. Residents only turn around `y`. */
export interface Rotation {
	x?: number;
	y: number;
	z?: number;
}

export interface Resident {
	id: number;
	regionId: number;
	assistant: ResidentAssistant;
	position: Point | null;
	rotation: Rotation | null;
	behavior: ResidentBehavior;
	behaviorSettings: BehaviorSettings | null;
	openingMessage: string | null;
	customPrompt: string | null;
	publicDescription: string | null;
	zoneAccess: ZoneAccess;
}

/** Where and how a resident's body is. `exitPosition` is where they stand up from their spot. */
export interface BodyPlacement {
	position: Point;
	rotation: Rotation | null;
	spotId: string | null;
	activityId: string | null;
	posture: Posture;
	exitPosition: Point | null;
}

/** Where a session has a resident. */
export interface ResidentState extends BodyPlacement {
	regionId: number | null;
}

/** What a resident's body is doing right now. */
export interface BodyState {
	posture: Posture;
	spotId: string | null;
	activityId: string | null;
	pose: string | null;
}

export interface ResidentPose {
	name: string;
	posture: Posture;
	hold: boolean;
	vrmBlendshapes: ExpressionWeight[] | null;
	animationUrl: string | null;
}

/** Something a resident does. Each verb has details of its own besides the ones named here. */
export interface ResidentAction {
	[detail: string]: unknown;
	verb: string;
	target?: string | number | null;
	activity?: string | null;
	description?: string;
	pose?: string | null;
	steps?: ResidentAction[];
	line?: string;
	expression?: ResidentExpression | null;
}

/** The emotion and the pose that go with a resident's line. */
export interface ResidentExpression {
	emotion?: string | null;
	pose?: string | null;
}

/** How something a resident did ended, and why when it wasn't completed. */
export interface ActionResult {
	outcome: 'completed' | 'failed' | 'interrupted';
	reason: string | null;
}

/** An amount of an item. A null quantity never runs out. */
export interface ItemQuantity {
	itemId: number;
	quantity: number | null;
}

export interface InventoryItem extends ItemQuantity {
	name: string;
	description: string;
	basePrice: number | null;
	cardImageUrl: string | null;
	madeBy: string | null;
	soundUrl: string | null;
	soundHash: string | null;
	canExamine: boolean;
	canUse: boolean;
}

/** An item that changes hands, as the player sees it. */
export interface ExchangedItem extends ItemQuantity {
	name: string;
	cardImageUrl: string | null;
}

/** What somebody asks the player for. */
export interface HandoverRequest {
	id: number;
	credits: number;
	items: ExchangedItem[];
	reason: string;
	affordable: boolean;
	askedBy: string;
}

/** Who or what holds an inventory. */
export type InventoryHolder =
	| { type: 'player' }
	| { type: 'resident'; residentId: number }
	| { type: 'object'; regionId: number; objectId: string };

/** What a request changed in the player's inventory. */
export interface InventoryChanges {
	credits: number;
	items: { itemId: number; name: string; delta: number }[];
}

/** What someone holds in a session. Null credits never run out. */
export interface Inventory {
	credits: number | null;
	items: InventoryItem[];
}

/**
 * One check of a quest or an activity, or a group of them: `all`, `any` and
 * `not` hold more conditions. An id is null until it is picked in the editor.
 */
export type Condition =
	| { all: (Condition | null)[] }
	| { any: (Condition | null)[] }
	| { not: Condition | null }
	| { enterRegion: number | null }
	| { enterZone: { region: number | null; zone: string } }
	| { talkTo: number | null }
	| { use: { region: number | null; object: string; activity: string } }
	| { residentDid: { resident: number | null; region: number | null; object: string; activity: string } }
	| { has: { item: number | null; atLeast?: number } }
	| { credits: { atLeast?: number } }
	| { knows: number | null }
	| { acknowledged: { resident: number | null; fact: number | null } }
	| { flag: string | { quest: string; name: string } }
	| { question: string }
	| { beat: string }
	| { sentiment: { resident: number | null; kind: string; atLeast?: number; atMost?: number } }
	| { questState: { quest: string; state: string } }
	| { declinedTimes: { quest: string; atLeast: number } }
	| { gaveTo: { resident: number | null; item: number | null; atLeast: number } }
	| { spentWith: { resident: number | null; atLeast: number } }
	| { messagesWith: { resident: number | null; atLeast: number } }
	| { giverIn: { region: number | null; zone: string } }
	| { othersInTheZone: { nobody: true } | { resident: number | null } }
	| { objectState: string }
	| { narrator: { requirement: string; outcome: string } };

type KeyOfEach<Union> = Union extends unknown ? keyof Union : never;

/** What a condition that isn't a group checks. */
export type ConditionKind = Exclude<KeyOfEach<Condition>, 'all' | 'any' | 'not'>;

export type ResponseEffect =
	| { type: 'giveItems' | 'takeItems'; items: ItemQuantity[] }
	| { type: 'giveCredits' | 'takeCredits'; amount: number }
	| { type: 'showText'; text: string }
	| { type: 'revealFact'; fact: number | null }
	| { type: 'makePassable' };

export interface ActivityResponse {
	condition: Condition | null;
	effects: ResponseEffect[];
}

/** What happens when the player uses one activity of an object. `items` describes the ones its responses name, by id. */
export interface ActivityTerms {
	objectId: string;
	activityId: string;
	responses: ActivityResponse[];
	vendorResidentId: number | null;
	items?: Record<number, { name: string; cardImageUrl: string | null }>;
}

/** What a session changed about one object. */
export interface SessionObjectState {
	regionId: number;
	objectId: string;
	state: ObjectState;
}

/** A passage of a region, and the one in another region it leads to. */
export interface PassageLink {
	passageId: string;
	targetRegionId: number;
	targetRegionName: string;
	targetPassageId: string;
	targetPassageName: string;
}

export interface RegionSettings {
	theme: string;
}

export interface Region {
	id: number;
	worldId: number;
	name: string;
	slug: string;
	description: string | null;
	environmentUrl: string | null;
	assistantContextPrompt: string | null;
	npcContextPrompt: string | null;
	settings: RegionSettings | null;
	layout: RegionLayout;
	cardImageUrl?: string | null;
	portraitImageUrl?: string | null;
	trackUrl?: string | null;
	trackOriginalName?: string | null;
	activityTerms?: ActivityTerms[];
	links?: PassageLink[];
}

/** A region as its world lists it, with what still has to be set up in it. */
export interface RegionSummary extends RegionPassages {
	warnings: { noPassages: boolean; unlinkedPassages: number };
}

export interface World {
	id: number;
	name: string;
	slug: string;
	description: string | null;
	assistantContextPrompt: string | null;
	npcContextPrompt: string | null;
	spawnRegionId: number | null;
	spawnPassageId: string | null;
	hasSpawn: boolean;
	narratorModelId: number | null;
	reviewReveals: boolean;
	creatorPasswordSet: boolean;
	sentimentDefinitions: SentimentDefinition[];
	cardImageUrl?: string | null;
	portraitImageUrl?: string | null;
	regionCount?: number;
	regions?: RegionSummary[];
	residents?: Resident[];
}

/** The region the player is in, as the world they see: `id` is the world's, and the residents are the ones there now. */
export interface CurrentWorld extends Region {
	regionId: number;
	residents: Resident[];
}

/** A saved visit to a world. `residentStates` holds the residents who aren't where the world has them, by their id. */
export interface WorldSession {
	id: number;
	title: string | null;
	updated_at: string;
	regionId: number | null;
	position: Point | null;
	arrivalFacing: number | null;
	hasConversations: boolean;
	creatorUnlocked: boolean;
	frozenResidentIds: number[];
	shimmeringResidentIds: number[];
	fakeShimmeringResidentIds: number[];
	residentStates: Record<number, ResidentState>;
	objectStates: SessionObjectState[];
}

/** A fact the player learned in a session. */
export interface KnownFact {
	factId: number;
	topic: string;
	summary: string;
	sourceName: string;
	learnedAt: string;
}

/** What the narrator says came of something the player tried. */
export interface Narration {
	narration: string;
	succeeded: boolean;
	changes?: InventoryChanges | null;
}

/** An item of a world, as its editor has it. */
export interface Item {
	id: number;
	name: string;
	description: string;
	basePrice: number | null;
	contents: string | null;
	useRequirement: string | null;
	consumedOnUse: boolean;
	releasesCredits: number;
	releasesItems: ItemQuantity[];
	revealsFactId: number | null;
	stateEntryId: number | null;
	offeredByAssistantId: number | null;
	cardImageUrl?: string | null;
	soundUrl?: string | null;
	soundHash?: string | null;
	usage?: number;
}

/** Something a resident knows and the player can find out, as its editor has it. */
export interface Fact {
	id: number;
	topic: string;
	content: string;
	disclosure: string;
	relayResidentIds: number[];
	usage: number;
}

/** A fact as a picker shows it. */
export interface FactChoice {
	id: number;
	topic: string;
	holderName: string;
}

/** What somebody or something holds when a session starts. Null credits never run out. */
export interface StartingInventory {
	credits: number | null;
	items: StartingItem[];
}

export interface StartingItem extends ItemQuantity {
	forSale?: boolean;
	takeable?: boolean;
}
