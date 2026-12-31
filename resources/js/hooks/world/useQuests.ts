import { useCallback, useEffect, useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import type { AnnouncedEnding, QuestNotice, SessionCampaign, SessionQuestRun } from '../../types/quests.ts';
import echo from '../../echo.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { inventoryReceived } from '../../store/world/inventory.ts';
import { endingAnnounced, questRunsChanged, useAbandonQuestMutation, useSessionQuestsQuery, useWriteEndingAgainMutation } from '../../store/world/sessionQuests.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

/** Something shown once, with a key of its own to mount it by. */
type Queued<Announcement> = Announcement & { key: string };

export interface SessionQuests {
	runs: SessionQuestRun[];
	campaigns: SessionCampaign[];
	notice: Queued<QuestNotice> | null;
	dismissNotice: () => void;
	ending: Queued<AnnouncedEnding> | null;
	dismissEnding: () => void;
	showEnding: (ending: AnnouncedEnding) => void;
	/** Queues the ending to be written again after it failed. */
	retryEnding: (runId: number) => void;
	abandon: (runId: number) => Promise<void>;
}

const NO_RUNS: SessionQuestRun[] = [];
const NO_CAMPAIGNS: SessionCampaign[] = [];

/**
 * The session's quests, kept current from the server's broadcasts: runs,
 * campaigns, a queue of notices to announce, and a queue of endings to show.
 * A reward arrives with the player's inventory after it.
 */
export default function useQuests(sessionIds: SessionIds | null): SessionQuests {
	const dispatch = useAppDispatch();
	const { currentData: quests } = useSessionQuestsQuery(sessionIds ?? skipToken);
	const [writeEndingAgain] = useWriteEndingAgainMutation();
	const [abandonQuest] = useAbandonQuestMutation();
	const [notices, setNotices] = useState<Queued<QuestNotice>[]>([]);
	const [endings, setEndings] = useState<Queued<AnnouncedEnding>[]>([]);
	const showEnding = useCallback((ending: AnnouncedEnding) => setEndings((current) => [...current, { ...ending, key: crypto.randomUUID() }]), []);

	useEffect(() => {
		if (!sessionIds) return undefined;
		const channelName = `world-session.${sessionIds.sessionId}`;
		const channel = echo.private(channelName);
		channel.listen('.quests.updated', (data: { runs: SessionQuestRun[]; notices: QuestNotice[] }) => {
			dispatch(questRunsChanged(sessionIds, data.runs));
			data.notices.forEach((notice) => { if (notice.type === 'rewardGiven') dispatch(inventoryReceived(sessionIds, notice.inventory)); });
			const shown = data.notices.filter((notice) => notice.type !== 'questAvailable');
			if (shown.length > 0) setNotices((current) => [...current, ...shown.map((notice) => ({ ...notice, key: crypto.randomUUID() }))]);
		});
		channel.listen('.quests.ending', (ending: AnnouncedEnding) => {
			dispatch(endingAnnounced(sessionIds, ending));
			showEnding(ending);
		});

		return () => {
			channel.stopListening('.quests.updated');
			channel.stopListening('.quests.ending');
			echo.leave(channelName);
		};
	}, [sessionIds, dispatch, showEnding]);

	const dismissNotice = useCallback(() => setNotices((current) => current.slice(1)), []);
	const dismissEnding = useCallback(() => setEndings((current) => current.slice(1)), []);

	return {
		runs: quests?.runs ?? NO_RUNS,
		campaigns: quests?.campaigns ?? NO_CAMPAIGNS,
		notice: notices[0] ?? null,
		dismissNotice,
		ending: endings[0] ?? null,
		dismissEnding,
		showEnding,
		retryEnding: (runId) => { if (sessionIds) void writeEndingAgain({ ...sessionIds, runId }); },
		abandon: async (runId) => { if (sessionIds) await abandonQuest({ ...sessionIds, runId }); },
	};
}
