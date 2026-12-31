import { skipToken } from '@reduxjs/toolkit/query/react';
import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Header from '../components/Header.tsx';
import McpServerAccordion from '../components/mcp/McpServerAccordion.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import useMcpServers from '../hooks/useMcpServers.ts';
import { useConnectedMcpServerIdsQuery } from '../store/mcpConnections.ts';
import { useMcpServersQuery } from '../store/mcpServers.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { EditedMcpServer } from '../hooks/useMcpServers.ts';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { SavedMcpServer } from '../store/mcpServers.ts';

/** The assistant the page is opened from, or null when it is opened from the home page. */
type PageAssistant = Pick<AssistantContext, 'assistantId' | 'assistantName'> | null;

/** The header of the page. There is no `count` while the servers load. */
function McpServersHeader({ assistantId, count }: { assistantId: number | null; count?: number }) {
	const navigate = useNavigate();

	return (
		<Header
			{...(assistantId
				? { settingsPath: `/assistants/${assistantId}/settings`, menuItems: getAssistantMenuItems(assistantId), onBack: () => void navigate(-1) }
				: { hideSettings: true, onBack: () => void navigate('/') })}
			status={pageStatus({ isLoading: count === undefined })}
			counter={count === undefined ? undefined : `SERVERS: ${count}`}
		>
			<span className="text-fg-2 text-sm tracking-[0.05em]">MCP Servers</span>
		</Header>
	);
}

interface McpServersEditorProps {
	assistant: PageAssistant;
	saved: SavedMcpServer[];
	connectedIds: number[];
}

function McpServersEditor({ assistant, saved, connectedIds }: McpServersEditorProps) {
	const assistantId = assistant?.assistantId ?? null;
	const { servers, addServer, updateServer, updateConnection, lacksRoles, saveServer, deleteServer } = useMcpServers({ saved, assistantId, connectedIds });
	const [deleteTarget, setDeleteTarget] = useState<EditedMcpServer | null>(null);

	const confirmDelete = (server: EditedMcpServer) => {
		setDeleteTarget(null);
		void deleteServer(server);
	};

	return (
		<>
			<McpServersHeader assistantId={assistantId} count={servers.length} />

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
				<AnimatePresence initial={false}>
					{servers.map((server) => (
						<McpServerAccordion
							key={server.uid}
							server={server}
							onUpdate={(changes) => updateServer(server, changes)}
							onSave={() => void saveServer(server)}
							onDelete={() => setDeleteTarget(server)}
							assistantId={assistantId}
							assistantName={assistant ? assistant.assistantName || 'this assistant' : null}
							onConnectionChange={(changes) => updateConnection(server, changes)}
							lacksRoles={lacksRoles(server)}
						/>
					))}
				</AnimatePresence>

				{servers.length === 0 && (
					<div className="text-fg-3 text-sm text-center py-8">
						No MCP servers configured.
					</div>
				)}
			</div>

			<div className="px-5 py-3 border-t border-line-1 shrink-0">
				<button
					type="button"
					onClick={addServer}
					className="w-full text-[0.75rem] tracking-[0.1em] py-3 transition-colors border border-dashed border-line-1 text-success cursor-pointer hover:border-success/50 hover:bg-bg-1"
				>
					+ ADD MCP SERVER
				</button>
			</div>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete MCP server"
					message={`Delete MCP server "${deleteTarget.name || 'Untitled'}"? Every assistant connected to it is disconnected first.`}
					onConfirm={() => confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}

/**
 * The user's MCP servers, which assistants can connect to for their tools. It
 * opens from the home page or from inside an assistant, whose menu it then shows.
 */
export default function McpServersPage() {
	const assistant = useOutletContext<AssistantContext | undefined>() ?? null;
	const servers = useMcpServersQuery();
	const connectedIds = useConnectedMcpServerIdsQuery(assistant?.assistantId ?? skipToken);
	const { isLoading } = useFreshAnswer(servers, connectedIds);

	if (!isLoading) return <McpServersEditor assistant={assistant} saved={servers.data ?? []} connectedIds={connectedIds.data ?? []} />;

	return (
		<>
			<McpServersHeader assistantId={assistant?.assistantId ?? null} />
			<div className="flex-1 p-5">
				<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
			</div>
		</>
	);
}
