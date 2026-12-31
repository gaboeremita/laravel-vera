type ChangeStatus = 'pending' | 'outdated' | 'approved' | 'done' | 'denied' | 'canceled' | 'failed';

interface ChangeCounts {
	inserted: number;
	updated: number;
	deleted: number;
}

/** A change to a database that waits for the user's approval, as its MCP server describes it. */
export interface ChangeRequest extends ChangeCounts {
	id: string;
	status: ChangeStatus;
	reason: string;
	table: string;
	version: string;
	generated: string[];
	payload: { sql?: string };
	error?: string | null;
}

type RowValues = Record<string, unknown>;

/** A row a change affects. An inserted one has no `before`, and a deleted one no `after`. */
export interface ChangedRow {
	before: RowValues | null;
	after: RowValues | null;
}

const WAITING: ChangeStatus[] = ['pending', 'outdated'];

export const isWaiting = ({ status }: Pick<ChangeRequest, 'status'>): boolean => WAITING.includes(status);

export const changedRowCount = ({ inserted, updated, deleted }: ChangeCounts): number => inserted + updated + deleted;

/** What a change does, such as "Updates 3 rows in sales.specialoffer". */
export function describeChange({ table, inserted, updated, deleted }: ChangeCounts & { table: string }): string {
	const counts: [string, number][] = [['inserts', inserted], ['updates', updated], ['deletes', deleted]];
	const changes = counts
		.filter(([, count]) => count > 0)
		.map(([verb, count]) => `${verb} ${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`)
		.join(', ');
	return `${changes.charAt(0).toUpperCase()}${changes.slice(1)} in ${table}`;
}

/** The columns of the rows a change affects, those that get another value first. */
export function changedColumnsFirst(rows: ChangedRow[]): string[] {
	const columns = [...new Set(rows.flatMap(({ before, after }) => Object.keys(before ?? after ?? {})))];
	const changes = (column: string) => rows.some(({ before, after }) => before && after && JSON.stringify(before[column]) !== JSON.stringify(after[column]));
	return [...columns.filter(changes), ...columns.filter((column) => !changes(column))];
}
