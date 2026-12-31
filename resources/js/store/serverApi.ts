import { createApi } from '@reduxjs/toolkit/query/react';
import { requestServer } from './requestServer.ts';

/** What the server sends, cached for every component that asks for it. Each resource adds its endpoints with `injectEndpoints`. */
export const serverApi = createApi({
	reducerPath: 'serverApi',
	baseQuery: requestServer,
	tagTypes: ['Archive', 'Assistant', 'Creator', 'DiscordDiscovery', 'Document', 'Fact', 'Item', 'McpConnection', 'McpServer', 'ObjectStock', 'Prompt', 'Provider', 'Quest', 'Region', 'Resident', 'SavedChat', 'Settings', 'StartingInventory', 'Subagent', 'World'],
	// Assistants and queued jobs change data too, so a cached copy is shown at once and read again.
	refetchOnMountOrArgChange: true,
	// By default a reload waits until no request is pending, and a chat reply can take minutes.
	invalidationBehavior: 'immediately',
	endpoints: () => ({}),
});
