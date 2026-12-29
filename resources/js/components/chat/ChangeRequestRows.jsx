import { useCallback, useState } from 'react';
import useServerData from '../../hooks/useServerData.js';
import { changedColumnsFirst } from '../../utils/changeRequests.js';
import { reportChange } from '../../utils/reportChange.js';
import { Table, TableCell, TableHead, TableHeader } from '../common/Table.jsx';

const FAILURE = 'Failed to load the rows';

function Value({ value }) {
	if (value === null || value === undefined) return <span className="text-fg-3">null</span>;
	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function ChangedValue({ before, after, column, isGenerated }) {
	const newValue = isGenerated ? <span className="text-fg-3 italic">set when it runs</span> : <Value value={after?.[column]} />;
	if (!before) return newValue;
	if (!after) return <span className="text-danger line-through"><Value value={before[column]} /></span>;
	if (!isGenerated && JSON.stringify(before[column]) === JSON.stringify(after[column])) return <Value value={after[column]} />;
	return <><span className="text-danger line-through"><Value value={before[column]} /></span> → <span className="text-success">{newValue}</span></>;
}

/** The rows a change affects, before and after, some at a time. `loadRows(offset)` gets them from the offset on. */
export default function ChangeRequestRows({ loadRows, total, generated, addToast }) {
	const loadFirst = useCallback(() => loadRows(0), [loadRows]);
	const { data: rows, setData: setRows, isLoading } = useServerData(loadFirst, { initial: [], failure: FAILURE, addToast });
	const [isLoadingMore, setIsLoadingMore] = useState(false);

	const loadMore = () => reportChange(addToast, { failure: FAILURE, setIsBusy: setIsLoadingMore }, async () => {
		const more = await loadRows(rows.length);
		setRows((current) => [...current, ...more]);
	});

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
				<button type="button" onClick={() => void loadMore()} disabled={isLoadingMore} className="text-accent text-[0.7rem] tracking-[0.1em] cursor-pointer disabled:text-fg-3">
					{isLoadingMore ? 'LOADING...' : `SHOW MORE (${rows.length.toLocaleString()} OF ${total.toLocaleString()})`}
				</button>
			)}
		</>
	);
}
