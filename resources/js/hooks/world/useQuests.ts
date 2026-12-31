import { useCallback, useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import type { AnnouncedEnding, QuestNotice, SessionCampaign, SessionQuestRun } from '../../types/quests.ts';
import type { Inventory } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import echo from '../../echo.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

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
	applyRun: (run: SessionQuestRun) => void;
	/** Queues the ending to be written again after it failed. */
	retryEnding: (runId: number) => Promise<void>;
	abandon: (runId: number) => Promise<void>;
}

function mergeRuns(current: SessionQuestRun[], changed: SessionQuestRun[]): SessionQuestRun[] {
	const byId = new Map(changed.map((run) => [run.id, run]));
	const kept = current.map((run) => byId.get(run.id) ?? run);
	return [...kept, ...changed.filter((run) => !current.some((existing) => existing.id === run.id))];
}

/**
 * The session's quests, kept current from the server's broadcasts: runs,
 * campaigns, a queue of notices to announce, and a queue of endings to show.
 * A reward arrives with the player's inventory after it, handed to onInventory.
 */
export default function useQuests(worldId: number | string, sessionId: number | string | null, onInventory?: (inventory: Inventory) => void): SessionQuests {
	const dispatch = useAppDispatch();
	const [runs, setRuns] = useState<SessionQuestRun[]>([]);
	const [campaigns, setCampaigns] = useState<SessionCampaign[]>([]);
	const [notices, setNotices] = useState<Queued<QuestNotice>[]>([]);
	const [endings, setEndings] = useState<Queued<AnnouncedEnding>[]>([]);

	useEffect(() => {
		if (!worldId || !sessionId) return undefined;
		let cancelled = false;

		// Everything after this first load arrives over the channel below.
		const load = async () => {
			try {
				const loaded = await readJson<{ runs: SessionQuestRun[]; campaigns: SessionCampaign[] }>(await api.get(route('worlds.sessions.quests.index', { world: worldId, session: sessionId })));
				if (cancelled) return;
				setRuns(loaded.runs);
				setCampaigns(loaded.campaigns);
			} catch {
				dispatch(toastShown('Failed to load your quests', 'error'));
			}
		};
		void load();

		const channelName = `world-session.${sessionId}`;
		const channel = echo.private(channelName);
		channel.listen('.quests.updated', (data: { runs: SessionQuestRun[]; notices: QuestNotice[] }) => {
			if (cancelled) return;
			setRuns((current) => mergeRuns(current, data.runs));
			data.notices.forEach((notice) => { if (notice.type === 'rewardGiven') onInventory?.(notice.inventory); });
			const shown = data.notices.filter((notice) => notice.type !== 'questAvailable');
			if (shown.length > 0) setNotices((current) => [...current, ...shown.map((notice) => ({ ...notice, key: crypto.randomUUID() }))]);
		});
		channel.listen('.quests.ending', (data: AnnouncedEnding) => {
			if (cancelled) return;
			if (data.runId) setRuns((current) => current.map((run) => (run.id === data.runId && run.status !== 'available' ? { ...run, ending: data.ending, endingStatus: data.endingStatus } : run)));
			if (data.campaignId) setCampaigns((current) => current.map((campaign) => (campaign.id === data.campaignId ? { ...campaign, ending: data.ending, endingStatus: data.endingStatus } : campaign)));
			setEndings((current) => [...current, { ...data, key: crypto.randomUUID() }]);
		});

		return () => {
			cancelled = true;
			channel.stopListening('.quests.updated');
			channel.stopListening('.quests.ending');
			echo.leave(channelName);
		};
	}, [worldId, sessionId, dispatch, onInventory]);

	const dismissNotice = useCallback(() => setNotices((current) => current.slice(1)), []);
	const dismissEnding = useCallback(() => setEndings((current) => current.slice(1)), []);
	const applyRun = useCallback((run: SessionQuestRun) => setRuns((current) => mergeRuns(current, [run])), []);
	const showEnding = useCallback((ending: AnnouncedEnding) => setEndings((current) => [...current, { ...ending, key: crypto.randomUUID() }]), []);

	const retryEnding = useCallback(async (runId: number) => {
		if (!sessionId) return;
		try {
			await readJson(await api.post(route('worlds.sessions.quest-runs.assess', { world: worldId, session: sessionId, questRun: runId }), {}));
			setRuns((current) => current.map((run) => (run.id === runId && run.status !== 'available' ? { ...run, endingStatus: 'pending' } : run)));
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Unable to write the ending again'), 'error'));
		}
	}, [worldId, sessionId, dispatch]);

	const abandon = useCallback(async (runId: number) => {
		if (!sessionId) return;
		try {
			applyRun(await readJson<SessionQuestRun>(await api.post(route('worlds.sessions.quest-runs.abandon', { world: worldId, session: sessionId, questRun: runId }), {})));
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Unable to abandon the quest'), 'error'));
		}
	}, [worldId, sessionId, applyRun, dispatch]);

	return { runs, campaigns, notice: notices[0] ?? null, dismissNotice, ending: endings[0] ?? null, dismissEnding, showEnding, applyRun, retryEnding, abandon };
}
