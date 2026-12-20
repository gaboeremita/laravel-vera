import { useCallback, useState } from 'react';
import Accordion from '../common/Accordion.jsx';
import CheckboxField from '../common/fields/CheckboxField.jsx';
import McpRolePermissions from './McpRolePermissions.jsx';

/** One role of an MCP server: whether the assistant has it, and what it allows. */
export default function McpRoleAccordion({ role, checked, onChange, loadPermissions, addToast }) {
	const [collapsed, setCollapsed] = useState(true);
	const loadGroup = useCallback((groupKey) => loadPermissions(role.id, groupKey), [loadPermissions, role.id]);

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
