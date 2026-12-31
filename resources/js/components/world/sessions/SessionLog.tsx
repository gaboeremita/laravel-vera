import { useState } from 'react';
import type { ComponentType } from 'react';
import Accordion from '../../common/Accordion.tsx';
import SelectField from '../../common/fields/SelectField.tsx';
import type { SessionIds } from '../../../store/world/sessions.ts';

/** The sessions of a world a log can be opened for. */
export interface LoggedSessions {
	worldId: number;
	sessions: { id: number; title: string | null }[];
}

interface SessionLogProps extends LoggedSessions {
	label: string;
	/** Reads what was recorded in a session, and shows it. */
	Entries: ComponentType<SessionIds>;
}

/** What was recorded in one of a world's sessions, chosen by the user. It is loaded when the log is opened. */
export default function SessionLog({ label, worldId, sessions, Entries }: SessionLogProps) {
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
				<Entries key={sessionId} worldId={worldId} sessionId={sessionId} />
			</Accordion>
		</div>
	);
}
