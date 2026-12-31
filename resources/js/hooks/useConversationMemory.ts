import { useState, useEffect, useEffectEvent } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import { failureReason, reportChange } from '../utils/reportChange.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

type SummaryMode = 'since_last' | 'full';

interface SavedMemory {
	long_term_memory: string | null;
	auto_summarize_enabled: boolean;
}

interface MemoryState extends SavedMemory {
	pending_count: number;
	is_summarizing: boolean;
}

interface SummaryRequest {
	queued: boolean;
	already_summarizing?: boolean;
}

interface ConversationMemory {
	memory: string;
	setMemory: (memory: string) => void;
	pendingCount: number;
	isLoading: boolean;
	isSaving: boolean;
	isSummarizing: boolean;
	isLocked: boolean;
	isUnlocking: boolean;
	autoSummarizeEnabled: boolean;
	isTogglingAutoSummarize: boolean;
	save: () => Promise<void | null>;
	summarizeSinceLast: () => Promise<void | null>;
	summarizeAsFarAsPossible: () => Promise<void | null>;
	forceUnlock: () => Promise<void | null>;
	toggleAutoSummarize: () => Promise<void | null>;
}

const POLL_INTERVAL_MS = 5000;

/** A conversation's long-term memory, and the summarizing that fills it. Nothing can be changed while a summary is being written. */
export default function useConversationMemory(assistantId: number | string, conversationId: number | string): ConversationMemory {
	const dispatch = useAppDispatch();
	const [memory, setMemory] = useState('');
	const [pendingCount, setPendingCount] = useState(0);
	const [isLoading, setIsLoading] = useState(true);
	const [isSaving, setIsSaving] = useState(false);
	const [isSummarizing, setIsSummarizing] = useState(false);
	const [isLocked, setIsLocked] = useState(false);
	const [isUnlocking, setIsUnlocking] = useState(false);
	const [autoSummarizeEnabled, setAutoSummarizeEnabled] = useState(false);
	const [isTogglingAutoSummarize, setIsTogglingAutoSummarize] = useState(false);

	const urlFor = (action: 'show' | 'update' | 'summarize' | 'unlock') => route(`memory.${action}`, { assistant: assistantId, conversation: conversationId });
	const fetchMemory = useEffectEvent(async () => readJson<MemoryState>(await api.get(urlFor('show'))));

	const showMemory = (data: MemoryState) => {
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
				if (isCurrent) dispatch(toastShown(failureReason(error, 'Failed to load memory'), 'error'));
			} finally {
				if (isCurrent) setIsLoading(false);
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [assistantId, conversationId, dispatch]);

	// A summary can also start on its own, and still be running when the user opens this page.
	useEffect(() => {
		if (!isLocked) return undefined;

		let isCurrent = true;
		const checkSummary = async () => {
			try {
				const data = await fetchMemory();
				if (!isCurrent) return;
				showMemory(data);
				if (!data.is_summarizing) dispatch(toastShown('Memory summarized', 'success'));
			} catch (error) {
				console.error('[useConversationMemory] could not check the summary', error);
			}
		};
		const poll = setInterval(() => void checkSummary(), POLL_INTERVAL_MS);

		return () => {
			isCurrent = false;
			clearInterval(poll);
		};
	}, [isLocked, assistantId, conversationId, dispatch]);

	const update = async (changes: Partial<SavedMemory>) => {
		const response = await api.put(urlFor('update'), changes);
		if (response.status === 409) setIsLocked(true);
		return readJson<SavedMemory>(response);
	};

	const save = () => dispatch(reportChange({ success: 'Memory saved', failure: 'Failed to save memory', setIsBusy: setIsSaving }, async () => {
		const saved = await update({ long_term_memory: memory });
		setMemory(saved.long_term_memory ?? '');
	}));

	const toggleAutoSummarize = () => dispatch(reportChange({ failure: 'Failed to update setting', setIsBusy: setIsTogglingAutoSummarize }, async () => {
		const saved = await update({ auto_summarize_enabled: !autoSummarizeEnabled });
		setAutoSummarizeEnabled(!!saved.auto_summarize_enabled);
	}));

	const summarize = (mode: SummaryMode) => dispatch(reportChange({ failure: 'Failed to queue summarization', setIsBusy: setIsSummarizing }, async () => {
		const data = await readJson<SummaryRequest>(await api.post(urlFor('summarize'), { mode }));
		if (data.queued) {
			dispatch(toastShown('Summarizing in the background — this may take a moment to appear', 'success'));
		} else if (data.already_summarizing) {
			dispatch(toastShown('Already summarizing in the background', 'error'));
		} else {
			dispatch(toastShown('Nothing new to summarize', 'success'));
		}
		if (data.queued || data.already_summarizing) setIsLocked(true);
	}));

	const forceUnlock = () => dispatch(reportChange({ success: 'Lock cleared', failure: 'Failed to clear lock', setIsBusy: setIsUnlocking }, async () => {
		const data = await readJson<Pick<SavedMemory, 'long_term_memory'>>(await api.post(urlFor('unlock')));
		setMemory(data.long_term_memory ?? '');
		setIsLocked(false);
	}));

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
