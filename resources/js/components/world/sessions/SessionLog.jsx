import { useCallback, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../../utils/api.js';
import Accordion from '../../common/Accordion.jsx';
import SelectField from '../../common/fields/SelectField.jsx';
import useServerData from '../../../hooks/useServerData.js';

function Entries({ routeName, worldId, sessionId, emptyMessage, failure, Row, addToast }) {
	const load = useCallback(async () => readJson(await api.get(route(routeName, { world: worldId, session: sessionId }))), [routeName, worldId, sessionId]);
	const { data: entries, isLoading } = useServerData(load, { initial: null, failure, addToast });

	if (isLoading) return <p className="text-fg-3 text-xs">Loading...</p>;
	if (entries === null) return null;
	if (entries.length === 0) return <p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">{emptyMessage}</p>;

	return <div className="space-y-2">{entries.map((entry) => <Row key={entry.id} entry={entry} />)}</div>;
}

/** What was recorded in one of a world's sessions, chosen by the user. It is loaded when the log is opened. */
export default function SessionLog({ label, routeName, worldId, sessions, emptyMessage, failure, Row, addToast }) {
	const [collapsed, setCollapsed] = useState(true);
	const [chosenId, setChosenId] = useState(null);

	if (sessions.length === 0) return null;

	const sessionId = chosenId ?? sessions[0].id;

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
