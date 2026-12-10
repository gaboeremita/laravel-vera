import { useState, useEffect, useEffectEvent } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';

const POLL_INTERVAL_MS = 5000;

/** A conversation's long-term memory, and the summarizing that fills it. Nothing can be changed while a summary is being written. */
export default function useConversationMemory(addToast, assistantId, conversationId) {
	const [memory, setMemory] = useState('');
	const [pendingCount, setPendingCount] = useState(0);
	const [isLoading, setIsLoading] = useState(true);
	const [isSaving, setIsSaving] = useState(false);
	const [isSummarizing, setIsSummarizing] = useState(false);
	const [isLocked, setIsLocked] = useState(false);
	const [isUnlocking, setIsUnlocking] = useState(false);
	const [autoSummarizeEnabled, setAutoSummarizeEnabled] = useState(false);
	const [isTogglingAutoSummarize, setIsTogglingAutoSummarize] = useState(false);

	const urlFor = (action) => route(`memory.${action}`, { assistant: assistantId, conversation: conversationId });
	const fetchMemory = useEffectEvent(async () => readJson(await api.get(urlFor('show'))));

	const showMemory = (data) => {
		setMemory(data.long_term_memory ?? '');
		setPendingCount(data.pending_count ?? 0);
		setIsLocked(!!data.is_summarizing);
		setAutoSummarizeEnabled(!!data.auto_summarize_enabled);
	};

	useEffect(() => {
		let isCurrent = true;
		const load = async () => {
			setIsLoading(true);
			setIsLocked(false);
			try {
				const data = await fetchMemory();
				if (isCurrent) showMemory(data);
			} catch (error) {
				if (isCurrent) addToast(error.message || 'Failed to load memory', 'error');
			} finally {
				if (isCurrent) setIsLoading(false);
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [assistantId, conversationId, addToast]);

	// A summary can also start on its own, and still be running when the user opens this page.
	useEffect(() => {
		if (!isLocked) return undefined;

		let isCurrent = true;
		const poll = setInterval(async () => {
			try {
				const data = await fetchMemory();
				if (!isCurrent) return;
				showMemory(data);
				if (!data.is_summarizing) addToast('Memory summarized', 'success');
			} catch (error) {
				console.error('[useConversationMemory] could not check the summary', error);
			}
		}, POLL_INTERVAL_MS);

		return () => {
			isCurrent = false;
			clearInterval(poll);
		};
	}, [isLocked, assistantId, conversationId, addToast]);

	const update = async (changes) => {
		const response = await api.put(urlFor('update'), changes);
		if (response.status === 409) setIsLocked(true);
		return readJson(response);
	};

	const save = () => reportChange(addToast, { success: 'Memory saved', failure: 'Failed to save memory', setIsBusy: setIsSaving }, async () => {
		const saved = await update({ long_term_memory: memory });
		setMemory(saved.long_term_memory ?? '');
	});

	const toggleAutoSummarize = () => reportChange(addToast, { failure: 'Failed to update setting', setIsBusy: setIsTogglingAutoSummarize }, async () => {
		const saved = await update({ auto_summarize_enabled: !autoSummarizeEnabled });
		setAutoSummarizeEnabled(!!saved.auto_summarize_enabled);
	});

	const summarize = (mode) => reportChange(addToast, { failure: 'Failed to queue summarization', setIsBusy: setIsSummarizing }, async () => {
		const data = await readJson(await api.post(urlFor('summarize'), { mode }));
		if (data.queued) {
			addToast('Summarizing in the background — this may take a moment to appear', 'success');
		} else if (data.already_summarizing) {
			addToast('Already summarizing in the background', 'error');
		} else {
			addToast('Nothing new to summarize', 'success');
		}
		if (data.queued || data.already_summarizing) setIsLocked(true);
	});

	const forceUnlock = () => reportChange(addToast, { success: 'Lock cleared', failure: 'Failed to clear lock', setIsBusy: setIsUnlocking }, async () => {
		const data = await readJson(await api.post(urlFor('unlock')));
		setMemory(data.long_term_memory ?? '');
		setIsLocked(false);
	});

	return {
		memory,
		setMemory,
		pendingCount,
		isLoading,
		isSaving,
		isSummarizing,
		isLocked,
		isUnlocking,
		autoSummarizeEnabled,
		isTogglingAutoSummarize,
		save,
		summarizeSinceLast: () => summarize('since_last'),
		summarizeAsFarAsPossible: () => summarize('full'),
		forceUnlock,
		toggleAutoSummarize,
	};
}
