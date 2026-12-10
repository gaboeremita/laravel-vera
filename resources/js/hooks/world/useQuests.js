import { useCallback, useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import echo from '../../echo.js';

function mergeRuns(current, changed) {
	const byId = new Map(changed.map((run) => [run.id, run]));
	const kept = current.map((run) => byId.get(run.id) ?? run);
	return [...kept, ...changed.filter((run) => !current.some((existing) => existing.id === run.id))];
}

/**
 * The session's quests, kept current from the server's broadcasts: runs,
 * campaigns, a queue of notices to announce, and a queue of endings to show.
 * A reward arrives with the player's inventory after it, handed to onInventory.
 */
export default function useQuests(worldId, sessionId, addToast, onInventory) {
	const [runs, setRuns] = useState([]);
	const [campaigns, setCampaigns] = useState([]);
	const [notices, setNotices] = useState([]);
	const [endings, setEndings] = useState([]);

	useEffect(() => {
		if (!worldId || !sessionId) return undefined;
		let cancelled = false;

		// Everything after this first load arrives over the channel below.
		const load = async () => {
			try {
				const loaded = await readJson(await api.get(route('worlds.sessions.quests.index', { world: worldId, session: sessionId })));
				if (cancelled) return;
				setRuns(loaded.runs);
				setCampaigns(loaded.campaigns);
			} catch {
				addToast('Failed to load your quests', 'error');
			}
		};
		void load();

		const channelName = `world-session.${sessionId}`;
		const channel = echo.private(channelName);
		channel.listen('.quests.updated', (data) => {
			if (cancelled) return;
			setRuns((current) => mergeRuns(current, data.runs));
			data.notices.filter((notice) => notice.inventory).forEach((notice) => onInventory?.(notice.inventory));
			const shown = data.notices.filter((notice) => notice.type !== 'questAvailable');
			if (shown.length > 0) setNotices((current) => [...current, ...shown.map((notice) => ({ ...notice, key: crypto.randomUUID() }))]);
		});
		channel.listen('.quests.ending', (data) => {
			if (cancelled) return;
			if (data.runId) setRuns((current) => current.map((run) => (run.id === data.runId ? { ...run, ending: data.ending, endingStatus: data.endingStatus } : run)));
			if (data.campaignId) setCampaigns((current) => current.map((campaign) => (campaign.id === data.campaignId ? { ...campaign, ending: data.ending, endingStatus: data.endingStatus } : campaign)));
			setEndings((current) => [...current, { ...data, key: crypto.randomUUID() }]);
		});

		return () => {
			cancelled = true;
			channel.stopListening('.quests.updated');
			channel.stopListening('.quests.ending');
			echo.leave(channelName);
		};
	}, [worldId, sessionId, addToast, onInventory]);

	const dismissNotice = useCallback(() => setNotices((current) => current.slice(1)), []);
	const dismissEnding = useCallback(() => setEndings((current) => current.slice(1)), []);
	const applyRun = useCallback((run) => setRuns((current) => mergeRuns(current, [run])), []);
	const showEnding = useCallback((ending) => setEndings((current) => [...current, { ...ending, key: crypto.randomUUID() }]), []);

	/** Queues the ending to be written again after it failed. */
	const retryEnding = useCallback(async (runId) => {
		try {
			await readJson(await api.post(route('worlds.sessions.quest-runs.assess', { world: worldId, session: sessionId, questRun: runId }), {}));
			setRuns((current) => current.map((run) => (run.id === runId ? { ...run, endingStatus: 'pending' } : run)));
		} catch (error) { addToast(error.message || 'Unable to write the ending again', 'error'); }
	}, [worldId, sessionId, addToast]);

	const abandon = useCallback(async (runId) => {
		try {
			applyRun(await readJson(await api.post(route('worlds.sessions.quest-runs.abandon', { world: worldId, session: sessionId, questRun: runId }), {})));
		} catch (error) {
			addToast(error.message || 'Unable to abandon the quest', 'error');
		}
	}, [worldId, sessionId, applyRun, addToast]);

	return { runs, campaigns, notice: notices[0] ?? null, dismissNotice, ending: endings[0] ?? null, dismissEnding, showEnding, applyRun, retryEnding, abandon };
}
