import { useCallback, useState } from 'react';
import type { AddToast } from '../../hooks/useToast.ts';
import type { McpRole, McpRolePermissions as RolePermissions } from '../../utils/mcpConnections.ts';
import Accordion from '../common/Accordion.tsx';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import McpRolePermissions from './McpRolePermissions.tsx';

interface McpRoleAccordionProps {
	role: McpRole;
	checked: boolean;
	onChange: (checked: boolean) => void;
	loadPermissions: (roleId: string, groupKey: string | null) => Promise<RolePermissions>;
	addToast: AddToast;
}

/** One role of an MCP server: whether the assistant has it, and what it allows. */
export default function McpRoleAccordion({ role, checked, onChange, loadPermissions, addToast }: McpRoleAccordionProps) {
	const [collapsed, setCollapsed] = useState(true);
	const loadGroup = useCallback((groupKey: string | null) => loadPermissions(role.id, groupKey), [loadPermissions, role.id]);

	return (
		<Accordion
			label={role.name.toUpperCase()}
			title={null}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			actions={<CheckboxField label={<span className="sr-only">{role.name}</span>} checked={checked} onChange={onChange} />}
		>
			<McpRolePermissions loadGroup={loadGroup} addToast={addToast} />
		</Accordion>
	);
}
