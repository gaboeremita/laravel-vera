import { useState } from 'react';
import { toolsIn } from '../../utils/tools.ts';
import type { ToolGroup as Group } from '../../utils/tools.ts';
import Accordion from '../common/Accordion.tsx';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import StatusBadge from '../common/StatusBadge.tsx';
import ToolGroupCheckbox from './ToolGroupCheckbox.tsx';
import type { ToolPicking } from './ToolGroupCheckbox.tsx';

/**
 * A group of tools with a checkbox for each and one for all of them, and the
 * groups inside it. A group's `intro` shows above its tools.
 */
export default function ToolGroup({ group, isPicked, onPick }: ToolPicking & { group: Group }) {
	const [collapsed, setCollapsed] = useState(true);
	const everyTool = toolsIn(group);
	const ownTools = toolsIn({ ...group, groups: [] });

	return (
		<Accordion
			label={group.name.toUpperCase()}
			title={null}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={everyTool.length > 0 && <StatusBadge>{everyTool.filter(isPicked).length} of {everyTool.length}</StatusBadge>}
			actions={everyTool.length > 0 && <ToolGroupCheckbox label={<span className="sr-only">All of {group.name}</span>} tools={everyTool} isPicked={isPicked} onPick={onPick} />}
		>
			{group.intro}
			{ownTools.map((tool) => (
				<div key={tool.name} className="space-y-1">
					<CheckboxField label={tool.label} checked={isPicked(tool)} onChange={(checked) => onPick([tool], checked)} />
					{tool.description && <p className="pl-5 text-fg-3 text-xs">{tool.description}</p>}
					{tool.warning && !isPicked(tool) && <p className="pl-5 text-warning text-xs">{tool.warning}</p>}
				</div>
			))}
			{group.groups.map((inner) => <ToolGroup key={inner.key} group={inner} isPicked={isPicked} onPick={onPick} />)}
		</Accordion>
	);
}
