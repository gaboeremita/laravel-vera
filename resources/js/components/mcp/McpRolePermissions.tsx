import { useMcpRolePermissionsQuery } from '../../store/mcpServers.ts';
import type { PermissionsOfRole } from '../../store/mcpServers.ts';
import type { McpRolePermissions as RolePermissions } from '../../utils/mcpConnections.ts';
import CollapsibleSection from '../common/CollapsibleSection.tsx';

type RoleOfServer = Pick<PermissionsOfRole, 'address' | 'roleId'>;

function GroupContents({ groups, permissions, ...role }: RolePermissions & RoleOfServer) {
	return (
		<>
			{groups.map((group) => (
				<CollapsibleSection key={group.name} title={group.name}>
					<div className="pl-5 space-y-3">
						{group.key
							? <McpRolePermissions {...role} groupKey={group.key} />
							: <GroupContents groups={group.groups ?? []} permissions={group.permissions ?? []} {...role} />}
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
export default function McpRolePermissions({ groupKey = null, ...role }: RoleOfServer & { groupKey?: string | null }) {
	const { data: contents, isLoading } = useMcpRolePermissionsQuery({ ...role, groupKey }, { refetchOnMountOrArgChange: false });

	if (isLoading) return <p className="text-fg-3 text-xs cursor-effect">Loading permissions...</p>;
	if (!contents) return <p className="text-danger text-xs">Couldn't load the permissions.</p>;
	if (contents.groups.length + contents.permissions.length === 0) return <p className="text-fg-3 text-xs">This role has no permissions.</p>;

	return <GroupContents groups={contents.groups} permissions={contents.permissions} {...role} />;
}
