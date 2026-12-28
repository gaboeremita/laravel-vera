import { useCallback, useContext } from 'react';
import { SourcesContext } from '../../contexts/sources.js';
import useServerData from '../../hooks/useServerData.js';
import { tableIn } from '../../utils/citations.js';
import CodeBlock from '../common/CodeBlock.jsx';
import { Table, TableCell, TableHead, TableHeader } from '../common/Table.jsx';

const inWords = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

function Part({ title, children }) {
	return (
		<div>
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">{title}</p>
			{children}
		</div>
	);
}

function DataTable({ columns, rows }) {
	return (
		<Table>
			<TableHead><tr>{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}</tr></TableHead>
			<tbody>
				{rows.map((row, index) => <tr key={index}>{columns.map((column) => <TableCell key={column}>{inWords(row[column] ?? '—')}</TableCell>)}</tr>)}
			</tbody>
		</Table>
	);
}

function Content({ children }) {
	const table = tableIn(children);
	return <div className="max-h-80 overflow-y-auto custom-scrollbar">{table ? <DataTable {...table} /> : <p className="whitespace-pre-wrap text-fg-1">{children}</p>}</div>;
}

const outcomeOf = ({ rows, error }) => error ?? (rows === undefined ? 'Received' : `${rows} ${rows === 1 ? 'row' : 'rows'}`);

function ProgramRequests({ requests }) {
	const rows = requests.map((request) => ({
		'Asked': request.function,
		'With': Object.entries(request.arguments).map(([name, value]) => `${name}: ${inWords(value)}`).join('\n'),
		'Got': outcomeOf(request),
	}));

	return <div className="max-h-80 overflow-y-auto whitespace-pre-wrap custom-scrollbar"><DataTable columns={['Asked', 'With', 'Got']} rows={rows} /></div>;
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
			{Object.entries(source.request).map(([name, value]) => <Part key={name} title={name}><CodeBlock wraps>{inWords(value)}</CodeBlock></Part>)}
			{source.programRequests.length > 0 && <Part title="Data available to this program"><ProgramRequests requests={source.programRequests} /></Part>}
			{source.contents.length > 0 && <Part title="What the assistant read">{source.contents.map((content, index) => <Content key={index}>{content}</Content>)}</Part>}
			{source.passage && <Part title="Original passage"><p className="whitespace-pre-wrap text-fg-1">{source.passage}</p></Part>}
		</div>
	);
}
