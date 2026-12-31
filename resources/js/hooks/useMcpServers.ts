import { useState } from 'react';
import { useAppDispatch } from '../store/hooks.ts';
import { useSetMcpConnectionMutation } from '../store/mcpConnections.ts';
import { useDeleteMcpServerMutation, useSaveMcpServerMutation } from '../store/mcpServers.ts';
import type { SavedMcpServer } from '../store/mcpServers.ts';
import { toastShown } from '../store/toasts.ts';
import { changed, formState } from '../utils/editableRecords.ts';
import type { Editable } from '../utils/editableRecords.ts';
import { hasConnectionWithoutRoles, movesToAnotherHost, NOT_WANTED, rolesToConnect, toMcpConnections } from '../utils/mcpConnections.ts';
import type { McpConnection } from '../utils/mcpConnections.ts';
import { savePayload } from '../utils/providerPayloads.ts';
import { failureReason } from '../utils/failureReason.ts';

/** An MCP server as its form edits it. `savedUrl` is the address it was last saved with. */
export type EditedMcpServer = Editable<Omit<SavedMcpServer, 'id'> & {
	id?: number;
	savedUrl?: string;
	token: string;
	connected: boolean;
	connection: McpConnection;
}>;

interface McpServers {
	servers: EditedMcpServer[];
	addServer: () => void;
	updateServer: (server: EditedMcpServer, changes: Partial<EditedMcpServer>) => void;
	updateConnection: (server: EditedMcpServer, changes: Partial<McpConnection>) => void;
	lacksRoles: (server: EditedMcpServer) => boolean;
	saveServer: (server: EditedMcpServer) => Promise<void>;
	deleteServer: (server: EditedMcpServer) => Promise<void>;
}

/** The saved servers, the assistant the page is about, if any, and the servers it is connected to. */
interface SavedMcpServers {
	saved: SavedMcpServer[];
	assistantId: number | null;
	connectedIds: number[];
}

const FIELDS = ['name', 'url', 'token'];

function toEditedServers({ saved, connectedIds }: SavedMcpServers): EditedMcpServer[] {
	const connections = toMcpConnections(connectedIds);

	return saved.map((server) => formState({ ...server, savedUrl: server.url, token: '', connected: !!connections[server.id], connection: connections[server.id] ?? NOT_WANTED }, true));
}

/**
 * The user's MCP servers, as the MCP servers page edits them. Given an
 * assistant, each server also says whether that assistant is connected to it,
 * and its `connection` holds whether it should be and with which roles, which
 * saving the server applies.
 */
export default function useMcpServers(savedServers: SavedMcpServers): McpServers {
	const { assistantId } = savedServers;
	const dispatch = useAppDispatch();
	const [servers, setServers] = useState(() => toEditedServers(savedServers));
	const [saveMcpServer] = useSaveMcpServerMutation();
	const [deleteMcpServer] = useDeleteMcpServerMutation();
	const [setMcpConnection] = useSetMcpConnectionMutation();

	const updateServer = (server: EditedMcpServer, changes: Partial<EditedMcpServer>) => setServers((current) => changed(current, server.uid, changes));

	const updateConnection = (server: EditedMcpServer, changes: Partial<McpConnection>) => setServers((current) => current.map((entry) => (entry.uid === server.uid
		? { ...entry, connection: { ...entry.connection, ...changes } }
		: entry)));

	const addServer = () => setServers((current) => [...current, formState({ name: '', url: '', token: '', has_token: false, offers: [], connected: false, connection: NOT_WANTED }, false)]);

	/** Whether the server can't be saved yet: the assistant is to be connected to it without a role. */
	const lacksRoles = (server: EditedMcpServer) => !!assistantId && hasConnectionWithoutRoles({ [server.id ?? 0]: server.connection }, server.connected ? [server.id ?? 0] : []);

	/** Connects, gives roles to or disconnects the assistant as the server's connection says. */
	const applyConnection = async (connectedAssistantId: number, server: EditedMcpServer, mcpServerId: number) => {
		const roleIds = rolesToConnect(server.connection, server.connected);
		if (roleIds) {
			await setMcpConnection({ assistantId: connectedAssistantId, mcpServerId, roleIds }).unwrap();
			updateServer(server, { connected: true });
		} else if (!server.connection.wanted && server.connected) {
			await setMcpConnection({ assistantId: connectedAssistantId, mcpServerId, roleIds: null }).unwrap();
			updateServer(server, { connected: false });
		}
	};

	const saveServer = async (server: EditedMcpServer) => {
		updateServer(server, { saving: true });
		try {
			const saved = await saveMcpServer({ id: server.id, payload: savePayload({ ...server }, FIELDS) }).unwrap();
			updateServer(server, { id: saved.id, savedUrl: saved.url, has_token: saved.has_token, offers: saved.offers, token: '' });
			if (movesToAnotherHost(server)) {
				updateServer(server, { connected: false, connection: NOT_WANTED, saving: false });
				dispatch(toastShown('MCP server saved. Connect your assistants to it again at its new address.', 'success'));
				return;
			}
			if (assistantId) await applyConnection(assistantId, server, saved.id);
			updateServer(server, { saving: false });
			dispatch(toastShown('MCP server saved', 'success'));
		} catch (error) {
			updateServer(server, { saving: false });
			dispatch(toastShown(failureReason(error, 'Failed to save MCP server')));
		}
	};

	const deleteServer = async (server: EditedMcpServer) => {
		if (server.id && (await deleteMcpServer(server.id)).error) return;
		setServers((current) => current.filter((entry) => entry.uid !== server.uid));
	};

	return { servers, addServer, updateServer, updateConnection, lacksRoles, saveServer, deleteServer };
}
