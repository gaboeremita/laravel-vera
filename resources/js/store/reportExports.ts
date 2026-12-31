import { route } from 'ziggy-js';
import type { ConversationOfAssistant, ReportExport } from '../types/chat.ts';
import { serverApi } from './serverApi.ts';

/** The PDF of a report in a conversation. */
interface ExportOfConversation extends ConversationOfAssistant {
	exportId: number;
}

const exportUrl = (action: 'show' | 'download' | 'retry', { assistantId, conversationId, exportId }: ExportOfConversation) => route(`conversations.reportExports.${action}`, { assistant: assistantId, conversation: conversationId, reportExport: exportId });

export const downloadUrl = (reportExport: ExportOfConversation): string => exportUrl('download', reportExport);

const reportExportsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		reportExport: build.query<ReportExport, ExportOfConversation>({
			query: (reportExport) => exportUrl('show', reportExport),
		}),
		retryReportExport: build.mutation<ReportExport, ExportOfConversation>({
			query: (reportExport) => ({ url: exportUrl('retry', reportExport), method: 'POST', body: {} }),
			onQueryStarted: async (reportExport, { dispatch, queryFulfilled }) => {
				const retried = await queryFulfilled.catch(() => null);
				if (retried) await dispatch(reportExportsApi.util.upsertQueryData('reportExport', reportExport, retried.data));
			},
		}),
	}),
});

export const { useReportExportQuery, useRetryReportExportMutation } = reportExportsApi;
