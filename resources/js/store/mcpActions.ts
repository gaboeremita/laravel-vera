import { route } from 'ziggy-js';
import type { ChangedRow, ChangeRequest } from '../utils/changeRequests.ts';
import { mcpActionKey } from '../utils/mcpActions.ts';
import type { McpAction, McpActionRequest } from '../utils/mcpActions.ts';
import { failureReason } from '../utils/failureReason.ts';
import { serverApi } from './serverApi.ts';

/** What an assistant asked MCP servers to do. */
interface ActionsOfAssistant {
	assistantId: number;
	requested: McpActionRequest[];
}

/** One action of an assistant, as `version` describes it. */
export interface ActionOfAssistant extends McpActionRequest {
	assistantId: number;
	version: string;
}

const paramsOf = ({ assistantId, mcpServerId, id }: ActionOfAssistant) => ({ assistant: assistantId, mcpServer: mcpServerId, action: id });

export const mcpActionsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The requested actions as their servers have them now, by key, with one call to each server. One that can't be read has only an `error`. */
		mcpActions: build.query<Record<string, McpAction>, ActionsOfAssistant>({
			queryFn: async ({ assistantId, requested }, _api, _options, request) => {
				const byServer = Object.entries(Object.groupBy(requested, ({ mcpServerId }) => mcpServerId));
				const loaded = await Promise.all(byServer.map(async ([mcpServer, ofServer = []]) => {
					const { data, error } = await request(route('assistants.mcp-servers.actions.index', { assistant: assistantId, mcpServer, ids: ofServer.map(({ id }) => id) }));
					const actions = error ? [] : data as ChangeRequest[];
					const reason = error ? failureReason(error, 'This request could not be loaded.') : 'The server no longer has this request.';
					return ofServer.map((action): [string, McpAction] => [mcpActionKey(action), actions.find(({ id }) => id === action.id) ?? { error: reason }]);
				}));

				return { data: Object.fromEntries(loaded.flat()) };
			},
		}),
		/** Some of the rows an action changes at a time, before and after. */
		mcpActionRows: build.infiniteQuery<ChangedRow[], ActionOfAssistant, number>({
			infiniteQueryOptions: { initialPageParam: 0, getNextPageParam: (_page, pages) => pages.flat().length },
			query: ({ queryArg, pageParam: offset }) => ({ url: route('assistants.mcp-servers.actions.rows', { ...paramsOf(queryArg), offset }), failure: 'Failed to load the rows' }),
		}),
		/** Approves or denies the version of an action the user is looking at. The `line` tells the assistant how it went. */
		answerMcpAction: build.mutation<{ action: ChangeRequest; line: string | null }, ActionOfAssistant & { accept: boolean }>({
			query: ({ accept, ...action }) => ({ url: route('assistants.mcp-servers.actions.answer', paramsOf(action)), method: 'POST', body: { accept, version: action.version }, failure: 'Unable to send your answer' }),
		}),
	}),
});

export const { useMcpActionsQuery, useMcpActionRowsInfiniteQuery, useAnswerMcpActionMutation } = mcpActionsApi;
