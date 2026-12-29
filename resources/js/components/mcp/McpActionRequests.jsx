import { useCallback } from 'react';
import { loadMcpActionRows, mcpActionKey, requestedMcpActions } from '../../utils/mcpActions.js';
import ChangeRequestCard from '../chat/ChangeRequestCard.jsx';

function McpActionRequest({ id, mcpServerId, mcpActions, disabled }) {
	const { assistantId, actions, answer, answeringKey, addToast } = mcpActions;
	const key = mcpActionKey({ id, mcpServerId });
	const action = actions[key];
	const loadRows = useCallback((offset) => loadMcpActionRows(assistantId, { id, mcpServerId }, offset), [assistantId, id, mcpServerId]);

	if (!action) return <p className="text-fg-3 text-xs cursor-effect">Loading the request...</p>;
	if (!action.status) return <p className="text-danger text-xs">{action.error}</p>;
	return (
		<ChangeRequestCard
			change={action}
			loadRows={loadRows}
			disabled={disabled}
			isAnswering={answeringKey === key}
			onAnswer={(accept) => void answer({ id, mcpServerId }, accept)}
			addToast={addToast}
		/>
	);
}

/** What a message's tools asked MCP servers to do. `mcpActions` is what useMcpActions returns. */
export default function McpActionRequests({ toolCalls, mcpActions, disabled }) {
	return requestedMcpActions(toolCalls).map(({ id, mcpServerId }) => (
		<McpActionRequest key={mcpActionKey({ id, mcpServerId })} id={id} mcpServerId={mcpServerId} mcpActions={mcpActions} disabled={disabled} />
	));
}
