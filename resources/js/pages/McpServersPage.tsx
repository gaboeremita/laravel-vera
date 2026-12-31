import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Header from '../components/Header.tsx';
import McpServerAccordion from '../components/mcp/McpServerAccordion.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import useMcpServers from '../hooks/useMcpServers.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { EditedMcpServer } from '../hooks/useMcpServers.ts';
import type { OptionalAssistantContext } from '../layouts/AssistantLayout.tsx';

/**
 * The user's MCP servers, which assistants can connect to for their tools. It
 * opens from the home page or from inside an assistant, whose menu it then shows.
 */
export default function McpServersPage() {
	const navigate = useNavigate();
	const { addToast, assistantId, assistantName } = useOutletContext<OptionalAssistantContext>();
	const { servers, isLoading, addServer, updateServer, updateConnection, lacksRoles, saveServer, deleteServer } = useMcpServers(addToast, assistantId ?? null);
	const [deleteTarget, setDeleteTarget] = useState<EditedMcpServer | null>(null);

	const confirmDelete = (server: EditedMcpServer) => {
		setDeleteTarget(null);
		void deleteServer(server);
	};

	return (
		<>
			<Header
				{...(assistantId
					? { settingsPath: `/assistants/${assistantId}/settings`, menuItems: getAssistantMenuItems(assistantId), onBack: () => void navigate(-1) }
					: { hideSettings: true, onBack: () => void navigate('/') })}
				status={pageStatus({ isLoading })}
				counter={isLoading ? undefined : `SERVERS: ${servers.length}`}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">MCP Servers</span>
			</Header>

			{isLoading ? (
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			) : (
				<>
					<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
						<AnimatePresence initial={false}>
							{servers.map((server) => (
								<McpServerAccordion
									key={server.uid}
									server={server}
									onUpdate={(changes) => updateServer(server, changes)}
									onSave={() => void saveServer(server)}
									onDelete={() => setDeleteTarget(server)}
									assistantId={assistantId ?? null}
									assistantName={assistantId ? assistantName || 'this assistant' : null}
									onConnectionChange={(changes) => updateConnection(server, changes)}
									lacksRoles={lacksRoles(server)}
									addToast={addToast}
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
				</>
			)}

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
