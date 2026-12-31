import { useState } from 'react';
import type { ExpressionWeight, SavedPose } from '../types/assistants.ts';

interface ExpressionRows {
	rows: ExpressionWeight[];
	setRows: (rows: ExpressionWeight[]) => void;
	expressions: ExpressionWeight[];
	discardEdits: () => void;
}

/** Saved weights go from 0 to 1, and the form shows them in percent. */
const inPercent = (blendshapes: ExpressionWeight[] | null | undefined): ExpressionWeight[] => (blendshapes ?? []).map((row) => (row.weight <= 1 ? { ...row, weight: Math.round(row.weight * 100) } : row));

/**
 * A pose's facial expressions as its form edits them. `rows` are the saved
 * ones until the user changes something, and again after `discardEdits`;
 * `expressions` leaves out the rows without a name.
 */
export default function useExpressionRows(pose: Partial<Pick<SavedPose, 'vrm_blendshapes'>> | null | undefined): ExpressionRows {
	const [edited, setEdited] = useState<ExpressionWeight[] | null>(null);
	const rows = edited ?? inPercent(pose?.vrm_blendshapes);

	return { rows, setRows: setEdited, expressions: rows.filter(({ expression }) => expression.trim()), discardEdits: () => setEdited(null) };
}
