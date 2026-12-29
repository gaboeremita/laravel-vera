import { inWords, readable } from '../../utils/readable.js';
import CodeBlock from './CodeBlock.jsx';
import { Table, TableCell, TableHead, TableHeader } from './Table.jsx';

export function Part({ title, children }) {
	return (
		<div>
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">{title}</p>
			{children}
		</div>
	);
}

export function DataTable({ columns, rows }) {
	return (
		<Table>
			<TableHead><tr>{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}</tr></TableHead>
			<tbody>
				{rows.map((row, index) => <tr key={index}>{columns.map((column) => <TableCell key={column}><span className="whitespace-pre-wrap">{inWords(row[column])}</span></TableCell>)}</tr>)}
			</tbody>
		</Table>
	);
}

const isShort = ({ content }) => content.kind === 'text' && !content.isLong;

/** Short values line up next to their names, and each of the others has its name above it. */
function Fields({ fields, isBoxed }) {
	const short = fields.filter(isShort);

	return (
		<div className="space-y-2">
			{short.length > 0 && (
				<dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 ${isBoxed ? 'bg-bg-1 border border-line-1 p-3' : ''}`}>
					{short.map(({ name, content }) => (
						<div key={name} className="contents">
							<dt className="text-fg-3">{name}</dt>
							<dd className="text-fg-1 min-w-0 break-words">{content.text}</dd>
						</div>
					))}
				</dl>
			)}
			{fields.filter((field) => !isShort(field)).map(({ name, content }) => <Part key={name} title={name}><Content content={content} /></Part>)}
		</div>
	);
}

function Content({ content, isBoxed = false }) {
	const { kind, text, language, columns, rows, fields } = content;

	switch (kind) {
		case 'code': return <CodeBlock wraps language={language}>{text}</CodeBlock>;
		case 'table': return <><DataTable columns={columns} rows={rows} /><Fields fields={fields} /></>;
		case 'fields': return <Fields fields={fields} isBoxed={isBoxed} />;
		default: return <p className={`whitespace-pre-wrap break-words text-fg-1 ${content.isLong ? 'font-mono text-[0.9em]' : ''}`}>{text}</p>;
	}
}

/** What a tool was given or returned, in the form that is easiest to read. A long one scrolls. */
export default function Readable({ value, isBoxed = false }) {
	return <div className="max-h-80 overflow-y-auto custom-scrollbar"><Content content={readable(value)} isBoxed={isBoxed} /></div>;
}
