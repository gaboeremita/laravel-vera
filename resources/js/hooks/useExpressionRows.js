import { useState } from 'react';

/** Saved weights go from 0 to 1, and the form shows them in percent. */
const inPercent = (blendshapes) => (blendshapes ?? []).map((row) => (row.weight <= 1 ? { ...row, weight: Math.round(row.weight * 100) } : row));

/**
 * A pose's facial expressions as its form edits them. `rows` are the saved
 * ones until the user changes something, and again after `discardEdits`;
 * `expressions` leaves out the rows without a name.
 */
export default function useExpressionRows(pose) {
	const [edited, setEdited] = useState(null);
	const rows = edited ?? inPercent(pose?.vrm_blendshapes);

	return { rows, setRows: setEdited, expressions: rows.filter(({ expression }) => expression.trim()), discardEdits: () => setEdited(null) };
}
