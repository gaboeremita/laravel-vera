import { useCallback, useContext } from 'react';
import { SourcesContext } from '../../contexts/sources.js';
import useServerData from '../../hooks/useServerData.js';
import { inWords } from '../../utils/readable.js';
import Readable, { DataTable, Part } from '../common/Readable.jsx';

const outcomeOf = ({ rows, error }) => error ?? (rows === undefined ? 'Received' : `${rows} ${rows === 1 ? 'row' : 'rows'}`);

function ProgramRequests({ requests }) {
	const rows = requests.map((request) => ({
		'Asked': request.function,
		'With': Object.entries(request.arguments).map(([name, value]) => `${name}: ${inWords(value)}`).join('\n'),
		'Got': outcomeOf(request),
	}));

	return <div className="max-h-80 overflow-y-auto custom-scrollbar"><DataTable columns={['Asked', 'With', 'Got']} rows={rows} /></div>;
}

/** What the assistant was given under an id, as they read it then. */
export default function SourceDetails({ sourceId }) {
	const { loadSource, addToast } = useContext(SourcesContext);
	const load = useCallback(() => loadSource(sourceId), [loadSource, sourceId]);
	const { data: source, isLoading } = useServerData(load, { initial: undefined, failure: 'Could not open the source', addToast });

	if (isLoading) return <p className="text-fg-3">Loading…</p>;
	if (source === null) return <p className="text-danger">Source not found.</p>;
	if (!source) return <p className="text-danger">The source could not be opened.</p>;

	return (
		<div className="space-y-3 border-l border-line-1 pl-4">
			<p className="text-accent">{[source.name, source.document].filter(Boolean).join(' · ')}</p>
			{Object.keys(source.request).length > 0 && <Readable value={source.request} isBoxed />}
			{source.programRequests.length > 0 && <Part title="Data available to this program"><ProgramRequests requests={source.programRequests} /></Part>}
			{source.contents.length > 0 && <Part title="What the assistant read">{source.contents.map((content, index) => <Readable key={index} value={content} />)}</Part>}
			{source.passage && <Part title="Original passage"><p className="whitespace-pre-wrap text-fg-1">{source.passage}</p></Part>}
		</div>
	);
}
