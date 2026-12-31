import type { ReactNode } from 'react';
import type { PickableTool } from '../../utils/tools.ts';
import CheckboxField from '../common/fields/CheckboxField.tsx';

export interface ToolPicking {
	isPicked: (tool: PickableTool) => boolean;
	onPick: (tools: PickableTool[], checked: boolean) => void;
}

interface ToolGroupCheckboxProps extends ToolPicking {
	label: ReactNode;
	tools: PickableTool[];
}

/** Ticks or unticks every one of the tools; a dash shows when only some are ticked. */
export default function ToolGroupCheckbox({ label, tools, isPicked, onPick }: ToolGroupCheckboxProps) {
	const picked = tools.filter(isPicked).length;

	return (
		<CheckboxField
			label={label}
			checked={picked === tools.length}
			isPartial={picked > 0 && picked < tools.length}
			onChange={(checked) => onPick(tools, checked)}
		/>
	);
}
