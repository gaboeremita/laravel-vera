import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import { changed, formState } from '../utils/editableRecords.js';
import { loadConnectedMcpServerIds, setMcpConnection } from '../utils/mcpConnections.js';
import { savePayload } from '../utils/providerPayloads.js';
import useServerData from './useServerData.js';

const FIELDS = ['name', 'url', 'token'];

/**
 * The user's MCP servers, as the MCP servers page edits them. Given an
 * assistant, each server also says whether that assistant is connected to it.
 */
export default function useMcpServers(addToast, assistantId = null) {
	const load = useCallback(async () => {
		const [loaded, connectedIds] = await Promise.all([
			readJson(await api.get(route('mcp-servers.index'))),
			assistantId ? loadConnectedMcpServerIds(assistantId) : [],
		]);
		return loaded.map((server) => formState({ ...server, token: '', connected: connectedIds.includes(server.id), connecting: false }, true));
	}, [assistantId]);
	const { data: servers, setData: setServers, isLoading } = useServerData(load, { initial: [], failure: 'Failed to load MCP servers', addToast });

	const updateServer = (server, changes) => setServers((current) => changed(current, server.uid, changes));

	const addServer = () => setServers((current) => [...current, formState({ name: '', url: '', token: '', has_token: false, connected: !!assistantId, connecting: false }, false)]);

	const setConnection = async (server, serverId, connected) => {
		updateServer(server, { connecting: true });
		try {
			await setMcpConnection(assistantId, serverId, connected);
			updateServer(server, { connected, connecting: false });
			addToast(connected ? `Connected to ${server.name}` : `Disconnected from ${server.name}`, 'success');
		} catch (error) {
			updateServer(server, { connecting: false });
			addToast(error.message || `Failed to ${connected ? 'connect to' : 'disconnect from'} ${server.name}`, 'error');
		}
	};

	/** A saved server connects or disconnects at once; a new one does when it is saved. */
	const toggleConnection = (server, connected) => {
		if (!server.id) {
			updateServer(server, { connected });
			return;
		}
		void setConnection(server, server.id, connected);
	};

	const saveServer = async (server) => {
		updateServer(server, { saving: true });
		try {
			const payload = savePayload(server, FIELDS);
			const saved = await readJson(server.id
				? await api.patch(route('mcp-servers.update', { mcpServer: server.id }), payload)
				: await api.post(route('mcp-servers.store'), payload));
			updateServer(server, { id: saved.id, has_token: saved.has_token, token: '', saving: false, ...(!server.id && { connected: false }) });
			addToast('MCP server saved', 'success');
			if (!server.id && assistantId && server.connected) await setConnection(server, saved.id, true);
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

	return { servers, isLoading, addServer, updateServer, saveServer, deleteServer, toggleConnection };
}
