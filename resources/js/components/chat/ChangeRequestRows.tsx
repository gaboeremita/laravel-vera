import { useMcpActionRowsInfiniteQuery } from '../../store/mcpActions.ts';
import type { ActionOfAssistant } from '../../store/mcpActions.ts';
import { changedColumnsFirst } from '../../utils/changeRequests.ts';
import type { ChangedRow } from '../../utils/changeRequests.ts';
import { Table, TableCell, TableHead, TableHeader } from '../common/Table.tsx';

interface ChangedValueProps extends ChangedRow {
	column: string;
	isGenerated: boolean;
}

interface ChangeRequestRowsProps {
	action: ActionOfAssistant;
	total: number;
	generated: string[];
}

function Value({ value }: { value: unknown }) {
	if (value === null || value === undefined) return <span className="text-fg-3">null</span>;
	return typeof value === 'string' ? value : JSON.stringify(value);
}

function ChangedValue({ before, after, column, isGenerated }: ChangedValueProps) {
	const newValue = isGenerated ? <span className="text-fg-3 italic">set when it runs</span> : <Value value={after?.[column]} />;
	if (!before) return newValue;
	if (!after) return <span className="text-danger line-through"><Value value={before[column]} /></span>;
	if (!isGenerated && JSON.stringify(before[column]) === JSON.stringify(after[column])) return <Value value={after[column]} />;
	return <><span className="text-danger line-through"><Value value={before[column]} /></span> → <span className="text-success">{newValue}</span></>;
}

/** The rows an action changes, before and after, some at a time. */
export default function ChangeRequestRows({ action, total, generated }: ChangeRequestRowsProps) {
	const { data, isLoading, isFetchingNextPage: isLoadingMore, fetchNextPage } = useMcpActionRowsInfiniteQuery(action);
	const rows = data?.pages.flat() ?? [];

	if (isLoading) return <p className="text-fg-3 text-xs cursor-effect">Loading rows...</p>;
	if (rows.length === 0) return <p className="text-danger text-xs">Couldn't load the rows.</p>;

	const columns = changedColumnsFirst(rows);
	return (
		<>
			<Table>
				<TableHead><tr>{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}</tr></TableHead>
				<tbody>
					{rows.map(({ before, after }, index) => (
						<tr key={index}>
							{columns.map((column) => (
								<TableCell key={column}><ChangedValue before={before} after={after} column={column} isGenerated={after !== null && generated.includes(column)} /></TableCell>
							))}
						</tr>
					))}
				</tbody>
			</Table>
			{rows.length < total && (
				<button type="button" onClick={() => void fetchNextPage()} disabled={isLoadingMore} className="text-accent text-[0.7rem] tracking-[0.1em] cursor-pointer disabled:text-fg-3">
					{isLoadingMore ? 'LOADING...' : `SHOW MORE (${rows.length.toLocaleString()} OF ${total.toLocaleString()})`}
				</button>
			)}
		</>
	);
}
