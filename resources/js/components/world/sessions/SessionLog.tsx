import { useCallback, useState } from 'react';
import type { ComponentType } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../../utils/api.ts';
import Accordion from '../../common/Accordion.tsx';
import SelectField from '../../common/fields/SelectField.tsx';
import useServerData from '../../../hooks/useServerData.ts';
import type { AddToast } from '../../../hooks/useToast.ts';

/** The sessions of a world a log can be opened for. */
export interface LoggedSessions {
	worldId: number | string;
	sessions: { id: number; title: string | null }[];
	addToast: AddToast;
}

interface LogSource<Entry> {
	routeName: 'worlds.sessions.quest-events.index' | 'worlds.sessions.reveal-attempts.index';
	emptyMessage: string;
	failure: string;
	Row: ComponentType<{ entry: Entry }>;
}

interface EntriesProps<Entry> extends LogSource<Entry> {
	worldId: number | string;
	sessionId: number;
	addToast: AddToast;
}

interface SessionLogProps<Entry> extends LogSource<Entry>, LoggedSessions {
	label: string;
}

function Entries<Entry extends { id: number }>({ routeName, worldId, sessionId, emptyMessage, failure, Row, addToast }: EntriesProps<Entry>) {
	const load = useCallback(async () => readJson<Entry[]>(await api.get(route(routeName, { world: worldId, session: sessionId }))), [routeName, worldId, sessionId]);
	const { data: entries, isLoading } = useServerData<Entry[] | null>(load, { initial: null, failure, addToast });

	if (isLoading) return <p className="text-fg-3 text-xs">Loading...</p>;
	if (entries === null) return null;
	if (entries.length === 0) return <p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">{emptyMessage}</p>;

	return <div className="space-y-2">{entries.map((entry) => <Row key={entry.id} entry={entry} />)}</div>;
}

/** What was recorded in one of a world's sessions, chosen by the user. It is loaded when the log is opened. */
export default function SessionLog<Entry extends { id: number }>({ label, routeName, worldId, sessions, emptyMessage, failure, Row, addToast }: SessionLogProps<Entry>) {
	const [collapsed, setCollapsed] = useState(true);
	const [chosenId, setChosenId] = useState<number | null>(null);

	const [latest] = sessions;
	if (!latest) return null;

	const sessionId = chosenId ?? latest.id;

	return (
		<div className="px-4 pb-6">
			<Accordion label={label} collapsed={collapsed} onToggle={() => setCollapsed((current) => !current)}>
				<div className="max-w-sm">
					<SelectField label="Session" value={sessionId} onChange={(id) => setChosenId(Number(id))}>
						{sessions.map((session) => <option key={session.id} value={session.id}>{session.title || `Session ${session.id}`}</option>)}
					</SelectField>
				</div>
				<Entries key={sessionId} routeName={routeName} worldId={worldId} sessionId={sessionId} emptyMessage={emptyMessage} failure={failure} Row={Row} addToast={addToast} />
			</Accordion>
		</div>
	);
}
