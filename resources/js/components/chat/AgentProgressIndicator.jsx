import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';

const POLL_INTERVAL_MS = 2000;

export default function AgentProgressIndicator({ assistantId, conversationId, active }) {
	const [status, setStatus] = useState(null);

	const [wasActive, setWasActive] = useState(active);
	if (active !== wasActive) {
		setWasActive(active);
		if (!active) setStatus(null);
	}

	useEffect(() => {
		if (!active) return;

		let cancelled = false;

		const poll = async () => {
			try {
				const data = await readJson(await api.get(route('conversations.agent-progress', { assistant: assistantId, conversation: conversationId })));
				if (!cancelled) setStatus(data.status);
			} catch (error) {
				console.error('[AgentProgressIndicator] poll failed', error);
			}
		};

		void poll();
		const interval = setInterval(poll, POLL_INTERVAL_MS);

		return () => {
			cancelled = true;
			clearInterval(interval);
		};
	}, [active, assistantId, conversationId]);

	if (!active || !status) return null;

	return (
		<div className="text-fg-3 text-[0.7rem] tracking-[0.05em] px-3 py-1 flex items-center gap-2">
			<span className="inline-block w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
			{status}
		</div>
	);
}
