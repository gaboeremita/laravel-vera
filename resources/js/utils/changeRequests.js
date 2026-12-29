const WAITING = ['pending', 'outdated'];

export const isWaiting = ({ status }) => WAITING.includes(status);

export const changedRowCount = ({ inserted, updated, deleted }) => inserted + updated + deleted;

/** What a change does, such as "Updates 3 rows in sales.specialoffer". */
export function describeChange({ table, inserted, updated, deleted }) {
	const changes = [['inserts', inserted], ['updates', updated], ['deletes', deleted]]
		.filter(([, count]) => count > 0)
		.map(([verb, count]) => `${verb} ${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`)
		.join(', ');
	return `${changes.charAt(0).toUpperCase()}${changes.slice(1)} in ${table}`;
}

/** The columns of the rows a change affects, those that get another value first. */
export function changedColumnsFirst(rows) {
	const columns = [...new Set(rows.flatMap(({ before, after }) => Object.keys(before ?? after)))];
	const changes = (column) => rows.some(({ before, after }) => before && after && JSON.stringify(before[column]) !== JSON.stringify(after[column]));
	return [...columns.filter(changes), ...columns.filter((column) => !changes(column))];
}
