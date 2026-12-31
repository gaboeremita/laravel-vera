import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import { changed, formState } from '../utils/editableRecords.ts';
import type { Editable } from '../utils/editableRecords.ts';
import { hasConnectionWithoutRoles, loadMcpConnections, movesToAnotherHost, NOT_WANTED, rolesToConnect, setMcpConnection } from '../utils/mcpConnections.ts';
import type { McpConnection, McpConnections, McpOffer } from '../utils/mcpConnections.ts';
import { savePayload } from '../utils/providerPayloads.ts';
import { failureReason } from '../utils/reportChange.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

/** An MCP server as the server sends it, without its token. */
export interface SavedMcpServer {
	id: number;
	name: string;
	url: string;
	has_token: boolean;
	offers: McpOffer[];
}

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
	isLoading: boolean;
	addServer: () => void;
	updateServer: (server: EditedMcpServer, changes: Partial<EditedMcpServer>) => void;
	updateConnection: (server: EditedMcpServer, changes: Partial<McpConnection>) => void;
	lacksRoles: (server: EditedMcpServer) => boolean;
	saveServer: (server: EditedMcpServer) => Promise<void>;
	deleteServer: (server: EditedMcpServer) => Promise<void>;
}

const NO_CONNECTIONS: McpConnections = {};
const NO_SERVERS: EditedMcpServer[] = [];

const FIELDS = ['name', 'url', 'token'];

/**
 * The user's MCP servers, as the MCP servers page edits them. Given an
 * assistant, each server also says whether that assistant is connected to it,
 * and its `connection` holds whether it should be and with which roles, which
 * saving the server applies.
 */
export default function useMcpServers(addToast: AddToast, assistantId: number | string | null = null): McpServers {
	const load = useCallback(async (): Promise<EditedMcpServer[]> => {
		const [loaded, connections] = await Promise.all([
			readJson<SavedMcpServer[]>(await api.get(route('mcp-servers.index'))),
			assistantId ? loadMcpConnections(assistantId) : NO_CONNECTIONS,
		]);
		return loaded.map((server) => formState({ ...server, savedUrl: server.url, token: '', connected: !!connections[server.id], connection: connections[server.id] ?? NOT_WANTED }, true));
	}, [assistantId]);
	const { data: servers, setData: setServers, isLoading } = useServerData(load, { initial: NO_SERVERS, failure: 'Failed to load MCP servers', addToast });

	const updateServer = (server: EditedMcpServer, changes: Partial<EditedMcpServer>) => setServers((current) => changed(current, server.uid, changes));

	const updateConnection = (server: EditedMcpServer, changes: Partial<McpConnection>) => setServers((current) => current.map((entry) => (entry.uid === server.uid
		? { ...entry, connection: { ...entry.connection, ...changes } }
		: entry)));

	const addServer = () => setServers((current) => [...current, formState({ name: '', url: '', token: '', has_token: false, offers: [], connected: false, connection: NOT_WANTED }, false)]);

	/** Whether the server can't be saved yet: the assistant is to be connected to it without a role. */
	const lacksRoles = (server: EditedMcpServer) => !!assistantId && hasConnectionWithoutRoles({ [server.id ?? 0]: server.connection }, server.connected ? [server.id ?? 0] : []);

	/** Connects, gives roles to or disconnects the assistant as the server's connection says. */
	const applyConnection = async (connectedAssistantId: number | string, server: EditedMcpServer, serverId: number) => {
		const roleIds = rolesToConnect(server.connection, server.connected);
		if (roleIds) {
			await setMcpConnection(connectedAssistantId, serverId, roleIds);
			updateServer(server, { connected: true });
		} else if (!server.connection.wanted && server.connected) {
			await setMcpConnection(connectedAssistantId, serverId, null);
			updateServer(server, { connected: false });
		}
	};

	const saveServer = async (server: EditedMcpServer) => {
		updateServer(server, { saving: true });
		try {
			const payload = savePayload({ ...server }, FIELDS);
			const saved = await readJson<SavedMcpServer>(server.id
				? await api.patch(route('mcp-servers.update', { mcpServer: server.id }), payload)
				: await api.post(route('mcp-servers.store'), payload));
			updateServer(server, { id: saved.id, savedUrl: saved.url, has_token: saved.has_token, offers: saved.offers, token: '' });
			if (movesToAnotherHost(server)) {
				updateServer(server, { connected: false, connection: NOT_WANTED, saving: false });
				addToast('MCP server saved. Connect your assistants to it again at its new address.', 'success');
				return;
			}
			if (assistantId) await applyConnection(assistantId, server, saved.id);
			updateServer(server, { saving: false });
			addToast('MCP server saved', 'success');
		} catch (error) {
			updateServer(server, { saving: false });
			addToast(failureReason(error, 'Failed to save MCP server'), 'error');
		}
	};

	const deleteServer = async (server: EditedMcpServer) => {
		try {
			if (server.id) await readJson(await api.delete(route('mcp-servers.destroy', { mcpServer: server.id })));
			setServers((current) => current.filter((entry) => entry.uid !== server.uid));
			addToast('MCP server deleted', 'success');
		} catch (error) {
			addToast(failureReason(error, 'Failed to delete MCP server'), 'error');
		}
	};

	return { servers, isLoading, addServer, updateServer, updateConnection, lacksRoles, saveServer, deleteServer };
}
