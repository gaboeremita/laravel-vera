import { route } from 'ziggy-js';
import type { ToolGroup } from '../utils/tools.ts';
import { serverApi } from './serverApi.ts';

export const { useToolGroupsQuery } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** VERA's own tools, in groups that can hold more groups. */
		toolGroups: build.query<ToolGroup[], void>({
			query: () => ({ url: route('tools.index'), failure: 'Failed to load the tools' }),
		}),
	}),
});
