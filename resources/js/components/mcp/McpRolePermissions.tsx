import { useCallback } from 'react';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import type { McpRolePermissions as RolePermissions } from '../../utils/mcpConnections.ts';
import CollapsibleSection from '../common/CollapsibleSection.tsx';

interface GroupLoading {
	loadGroup: (groupKey: string | null) => Promise<RolePermissions>;
	addToast: AddToast;
}

function GroupContents({ groups, permissions, loadGroup, addToast }: RolePermissions & GroupLoading) {
	return (
		<>
			{groups.map((group) => (
				<CollapsibleSection key={group.name} title={group.name}>
					<div className="pl-5 space-y-3">
						{group.key
							? <McpRolePermissions loadGroup={loadGroup} groupKey={group.key} addToast={addToast} />
							: <GroupContents groups={group.groups ?? []} permissions={group.permissions ?? []} loadGroup={loadGroup} addToast={addToast} />}
					</div>
				</CollapsibleSection>
			))}
			{permissions.length > 0 && (
				<ul className="list-disc pl-4 text-fg-3 text-xs space-y-1">
					{permissions.map(({ name, description }) => <li key={name}>{description ? `${name}: ${description}` : name}</li>)}
				</ul>
			)}
		</>
	);
}

/**
 * What is inside one group of a role's permissions, or its outermost groups
 * without a `groupKey`. Each group loads its contents when it's opened.
 */
export default function McpRolePermissions({ loadGroup, groupKey = null, addToast }: GroupLoading & { groupKey?: string | null }) {
	const load = useCallback(() => loadGroup(groupKey), [loadGroup, groupKey]);
	const { data: contents, isLoading } = useServerData<RolePermissions | null>(load, { initial: null, failure: 'Failed to load the permissions', addToast });

	if (isLoading) return <p className="text-fg-3 text-xs cursor-effect">Loading permissions...</p>;
	if (!contents) return <p className="text-danger text-xs">Couldn't load the permissions.</p>;
	if (contents.groups.length + contents.permissions.length === 0) return <p className="text-fg-3 text-xs">This role has no permissions.</p>;

	return <GroupContents groups={contents.groups} permissions={contents.permissions} loadGroup={loadGroup} addToast={addToast} />;
}
