import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import { changed, formState } from '../utils/editableRecords.js';
import { hasConnectionWithoutRoles, loadMcpConnections, movesToAnotherHost, NOT_WANTED, rolesToConnect, setMcpConnection } from '../utils/mcpConnections.js';
import { savePayload } from '../utils/providerPayloads.js';
import useServerData from './useServerData.js';

const FIELDS = ['name', 'url', 'token'];

/**
 * The user's MCP servers, as the MCP servers page edits them. Given an
 * assistant, each server also says whether that assistant is connected to it,
 * and its `connection` holds whether it should be and with which roles, which
 * saving the server applies.
 */
export default function useMcpServers(addToast, assistantId = null) {
	const load = useCallback(async () => {
		const [loaded, connections] = await Promise.all([
			readJson(await api.get(route('mcp-servers.index'))),
			assistantId ? loadMcpConnections(assistantId) : {},
		]);
		return loaded.map((server) => formState({ ...server, savedUrl: server.url, token: '', connected: !!connections[server.id], connection: connections[server.id] ?? NOT_WANTED }, true));
	}, [assistantId]);
	const { data: servers, setData: setServers, isLoading } = useServerData(load, { initial: [], failure: 'Failed to load MCP servers', addToast });

	const updateServer = (server, changes) => setServers((current) => changed(current, server.uid, changes));

	const updateConnection = (server, changes) => setServers((current) => current.map((entry) => (entry.uid === server.uid
		? { ...entry, connection: { ...entry.connection, ...changes } }
		: entry)));

	const addServer = () => setServers((current) => [...current, formState({ name: '', url: '', token: '', has_token: false, offers: [], connected: false, connection: NOT_WANTED }, false)]);

	/** Whether the server can't be saved yet: the assistant is to be connected to it without a role. */
	const lacksRoles = (server) => !!assistantId && hasConnectionWithoutRoles({ [server.id ?? 0]: server.connection }, server.connected ? [server.id] : []);

	/** Connects, gives roles to or disconnects the assistant as the server's connection says. */
	const applyConnection = async (server, serverId) => {
		const roleIds = rolesToConnect(server.connection, server.connected);
		if (roleIds) {
			await setMcpConnection(assistantId, serverId, roleIds);
			updateServer(server, { connected: true });
		} else if (!server.connection.wanted && server.connected) {
			await setMcpConnection(assistantId, serverId, null);
			updateServer(server, { connected: false });
		}
	};

	const saveServer = async (server) => {
		updateServer(server, { saving: true });
		try {
			const payload = savePayload(server, FIELDS);
			const saved = await readJson(server.id
				? await api.patch(route('mcp-servers.update', { mcpServer: server.id }), payload)
				: await api.post(route('mcp-servers.store'), payload));
			updateServer(server, { id: saved.id, savedUrl: saved.url, has_token: saved.has_token, offers: saved.offers, token: '' });
			if (movesToAnotherHost(server)) {
				updateServer(server, { connected: false, connection: NOT_WANTED, saving: false });
				addToast('MCP server saved. Connect your assistants to it again at its new address.', 'success');
				return;
			}
			if (assistantId) await applyConnection(server, saved.id);
			updateServer(server, { saving: false });
			addToast('MCP server saved', 'success');
		} catch (error) {
			updateServer(server, { saving: false });
			addToast(error.message || 'Failed to save MCP server', 'error');
		}
	};

	const deleteServer = async (server) => {
		try {
			if (server.id) await readJson(await api.delete(route('mcp-servers.destroy', { mcpServer: server.id })));
			setServers((current) => current.filter((entry) => entry.uid !== server.uid));
			addToast('MCP server deleted', 'success');
		} catch (error) {
			addToast(error.message || 'Failed to delete MCP server', 'error');
		}
	};

	return { servers, isLoading, addServer, updateServer, updateConnection, lacksRoles, saveServer, deleteServer };
}
