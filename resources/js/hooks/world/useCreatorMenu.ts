import { useCallback, useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { failureReason } from '../../utils/failureReason.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { creatorApi, useCreatorOverviewQuery } from '../../store/world/creator.ts';
import type { CreatorChange, CreatorOverview } from '../../store/world/creator.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

const LOG_LENGTH = 20;

export interface CreatorLogEntry {
	id: string;
	text: string;
}

export interface UnlockResult {
	ok: boolean;
	message: string | null;
}

interface CreatorMenuOptions {
	sessionIds: SessionIds | null;
	unlocked: boolean;
}

export interface CreatorMenuState {
	open: boolean;
	toggle: () => void;
	close: () => void;
	openResident: (residentId: number) => void;
	focusedResidentId: number | null;
	unlocked: boolean;
	unlock: (password: string) => Promise<UnlockResult>;
	overview: CreatorOverview | null;
	log: CreatorLogEntry[];
	addLogLine: (text: string) => void;
	/** Sends a change and logs it. Gives the server's answer, or false when it failed. */
	run: <Answer>(text: string, send: (change: CreatorChange) => PromiseLike<{ data?: Answer }>) => Promise<Answer | false>;
}

/**
 * The Creator menu's state in a world session: whether it is open and
 * unlocked, the overview of the world it shows, and the log of changes made
 * from it. `openResident` opens the menu on the Residents tab with that
 * resident selected.
 */
export default function useCreatorMenu({ sessionIds, unlocked }: CreatorMenuOptions): CreatorMenuState {
	const dispatch = useAppDispatch();
	const [open, setOpen] = useState(false);
	const [log, setLog] = useState<CreatorLogEntry[]>([]);
	const [focusedResidentId, setFocusedResidentId] = useState<number | null>(null);
	const { data: overview = null } = useCreatorOverviewQuery(open && unlocked && sessionIds ? sessionIds : skipToken);

	const toggle = useCallback(() => {
		setFocusedResidentId(null);
		setOpen((current) => !current);
	}, []);
	const close = useCallback(() => {
		setFocusedResidentId(null);
		setOpen(false);
	}, []);
	const openResident = useCallback((residentId: number) => {
		setFocusedResidentId(residentId);
		setOpen(true);
	}, []);

	const unlock = useCallback(async (password: string) => {
		if (!sessionIds) return { ok: false, message: null };
		const { error } = await dispatch(creatorApi.endpoints.unlockCreator.initiate({ ...sessionIds, password }, { track: false }));
		return { ok: !error, message: error ? failureReason(error, 'Unable to unlock the Creator menu') : null };
	}, [sessionIds, dispatch]);

	const addLogLine = useCallback((text: string) => {
		setLog((current) => [{ id: `${Date.now()}-${Math.random()}`, text }, ...current].slice(0, LOG_LENGTH));
	}, []);

	const run = useCallback<CreatorMenuState['run']>(async (text, send) => {
		if (!sessionIds) return false;
		const { data } = await send({ ...sessionIds, text });
		if (data === undefined) return false;
		addLogLine(text);
		return data;
	}, [sessionIds, addLogLine]);

	return { open, toggle, close, openResident, focusedResidentId, unlocked, unlock, overview, log, addLogLine, run };
}
