import type { ReactNode } from 'react';
import { inWords, readable } from '../../utils/readable.ts';
import type { DataRow, ReadableContent, ReadableField } from '../../utils/readable.ts';
import CodeBlock from './CodeBlock.tsx';
import { Table, TableCell, TableHead, TableHeader } from './Table.tsx';

export function Part({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div>
			<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">{title}</p>
			{children}
		</div>
	);
}

export function DataTable({ columns, rows }: { columns: string[]; rows: DataRow[] }) {
	return (
		<Table>
			<TableHead><tr>{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}</tr></TableHead>
			<tbody>
				{rows.map((row, index) => <tr key={index}>{columns.map((column) => <TableCell key={column}><span className="whitespace-pre-wrap">{inWords(row[column])}</span></TableCell>)}</tr>)}
			</tbody>
		</Table>
	);
}

interface TextField extends ReadableField {
	content: Extract<ReadableContent, { kind: 'text' }>;
}

const isShort = (field: ReadableField): field is TextField => field.content.kind === 'text' && !field.content.isLong;

/** Short values line up next to their names, and each of the others has its name above it. */
function Fields({ fields, isBoxed = false }: { fields: ReadableField[]; isBoxed?: boolean }) {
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

function Content({ content, isBoxed = false }: { content: ReadableContent; isBoxed?: boolean }) {
	switch (content.kind) {
		case 'code': return <CodeBlock wraps language={content.language}>{content.text}</CodeBlock>;
		case 'table': return <><DataTable columns={content.columns} rows={content.rows} /><Fields fields={content.fields} /></>;
		case 'fields': return <Fields fields={content.fields} isBoxed={isBoxed} />;
		case 'text': return <p className={`whitespace-pre-wrap break-words text-fg-1 ${content.isLong ? 'font-mono text-[0.9em]' : ''}`}>{content.text}</p>;
	}
}

/** What a tool was given or returned, in the form that is easiest to read. A long one scrolls. */
export default function Readable({ value, isBoxed = false }: { value: unknown; isBoxed?: boolean }) {
	return <div className="max-h-80 overflow-y-auto custom-scrollbar"><Content content={readable(value)} isBoxed={isBoxed} /></div>;
}
