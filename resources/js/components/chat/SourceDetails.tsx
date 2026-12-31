import { useCallback } from 'react';
import type { ProgramRequest, Source, Sources } from '../../contexts/sources.ts';
import useServerData from '../../hooks/useServerData.ts';
import { inWords } from '../../utils/readable.ts';
import Readable, { DataTable, Part } from '../common/Readable.tsx';

const outcomeOf = ({ rows, error }: ProgramRequest) => error ?? (rows === undefined ? 'Received' : `${rows} ${rows === 1 ? 'row' : 'rows'}`);

function ProgramRequests({ requests }: { requests: ProgramRequest[] }) {
	const rows = requests.map((request) => ({
		'Asked': request.function,
		'With': Object.entries(request.arguments).map(([name, value]) => `${name}: ${inWords(value)}`).join('\n'),
		'Got': outcomeOf(request),
	}));

	return <div className="max-h-80 overflow-y-auto custom-scrollbar"><DataTable columns={['Asked', 'With', 'Got']} rows={rows} /></div>;
}

/** What the assistant was given under an id, as they read it then. `sources` is what SourcesContext holds. */
export default function SourceDetails({ sources, sourceId }: { sources: Sources; sourceId: string }) {
	const { loadSource, addToast } = sources;
	const load = useCallback(() => loadSource(sourceId), [loadSource, sourceId]);
	const { data: source, isLoading } = useServerData<Source | null | undefined>(load, { initial: undefined, failure: 'Could not open the source', addToast });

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
