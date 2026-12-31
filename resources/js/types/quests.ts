import type { QuestReward } from '../utils/world/questReward.ts';
import type { Condition, Inventory } from './world.ts';

export type EndedQuestStatus = 'completed' | 'failed' | 'abandoned';

export type EndingStatus = 'pending' | 'written' | 'failed';

/** How one dimension of a rubric was judged, out of 10. */
export interface EndingScore {
	dimension: string;
	score: number;
	reason: string;
}

/** The written ending of a quest or a campaign. */
export interface QuestEnding {
	tier: string | null;
	title: string;
	epilogue: string;
	scores: EndingScore[];
}

/** A reward as it was given: by whom, and with which words. */
export interface GivenReward extends QuestReward {
	giverName: string;
	line: string;
}

/** A quest the player took on, with the beats they know of. */
export interface QuestRun {
	id: number;
	questId: number;
	key: string;
	title: string;
	description: string;
	campaignId: number | null;
	run: number;
	status: 'active' | EndedQuestStatus;
	beats: { id: string; text: string; finished: boolean; current: boolean }[];
	ending: QuestEnding | null;
	endingStatus: EndingStatus | null;
	reward: GivenReward | null;
	startedAt: string | null;
	endedAt: string | null;
}

/** A run of a session. The server tells nothing else about one the player hasn't started. */
export type SessionQuestRun = QuestRun | { id: number; status: 'available' };

export interface SessionCampaign {
	id: number;
	title: string;
	description: string;
	questIds: number[];
	ending: QuestEnding | null;
	endingStatus: EndingStatus | null;
}

/** The ending of a quest run or of a campaign, as it is shown on its own. */
export interface AnnouncedEnding {
	runId?: number;
	campaignId?: number;
	title: string;
	endingStatus: EndingStatus | null;
	ending: QuestEnding | null;
}

/** Something that happened with a quest. An ended one has its status as its text. */
export type QuestNotice = { questTitle: string } & (
	| { type: 'questStarted' | 'questAvailable' | 'beatFinished'; text: string }
	| { type: 'questEnded'; text: EndedQuestStatus }
	| { type: 'rewardGiven'; text: string; giverName: string; fromResident: boolean; reward: GivenReward; inventory: Inventory }
);

/** What an ending is judged by. */
export interface Rubric {
	guidance: string;
	dimensions: { name: string; description?: string }[];
	tiers: string[];
}

/** One beat of a quest, with what residents know, grant and judge while it is current. */
export interface QuestBeat {
	id: string;
	text: string;
	hidden?: boolean;
	requires?: string[];
	when?: Condition | null;
	knowledge?: { resident: number | null; prose: string }[];
	grants?: { resident: number | null; flag: string }[];
	questions?: { id: string; text: string; residents?: number[] }[];
}

/** How a quest begins: with the session, on a condition, or when a resident offers it. */
export type QuestStart =
	| { mode: 'auto' }
	| { mode: 'condition'; when: Condition | null }
	| { mode: 'offer'; giver: number | null; offerWhen?: Condition | null; offerQuestion?: string | null };

/** How another quest or campaign has to have ended. */
export interface QuestRequirement {
	quest?: string;
	campaign?: string;
	outcome: string;
}

/** Who or what hands over a quest's reward, and what the ending is told about it. */
export interface RewardDefinition {
	from: { resident?: number | null; object?: { region: number | null; object: string | null } };
	prose: string;
}

export interface QuestDefinition {
	description: string;
	start: QuestStart;
	requires: QuestRequirement[];
	repeatable: boolean;
	beats: QuestBeat[];
	complete: Condition | null;
	fail: Condition | null;
	rubric: Rubric;
	reward?: RewardDefinition | null;
}

/** A quest of a world, as its editor has it. */
export interface Quest {
	id: number;
	key: string;
	title: string;
	campaignId: number | null;
	definition: Partial<QuestDefinition>;
	sessionCount: number;
	problems: string[];
}

export interface CampaignDefinition {
	description: string;
	rubric: Rubric;
}

/** A campaign of a world, as its editor has it. */
export interface Campaign {
	id: number;
	key: string;
	title: string;
	definition: Partial<CampaignDefinition>;
	questIds: number[];
}

/** A quest a resident offers the player. */
export interface QuestOffer {
	id: number;
	questTitle: string;
	description: string;
	giver: string;
}
