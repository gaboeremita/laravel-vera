import { skipToken } from '@reduxjs/toolkit/query/react';
import { useEffect, useMemo, useRef } from 'react';
import { Download } from 'lucide-react';
import useReloadWhile from '../../hooks/useReloadWhile.ts';
import { downloadUrl, useReportExportQuery, useRetryReportExportMutation } from '../../store/reportExports.ts';
import type { ConversationOfAssistant, ReportExport } from '../../types/chat.ts';
import { dayInWords } from '../../utils/dates.ts';
import { fileSize } from '../../utils/fileSize.ts';
import { reportOutline } from '../../utils/reportOutline.ts';
import ActionCard from '../common/ActionCard.tsx';
import CollapsibleSection from '../common/CollapsibleSection.tsx';

interface ReportExportCardProps {
	conversation: ConversationOfAssistant;
	content?: string;
	reportExport: ReportExport;
}

const STATUSES = {
	queued: { label: 'preparing', color: 'text-accent' },
	ready: { label: 'ready', color: 'text-success' },
	failed: { label: 'failed', color: 'text-danger' },
};
const BUTTON = 'button-primary inline-flex items-center gap-2 text-[0.7rem]';
const BUTTON_LABELS: Partial<Record<keyof typeof STATUSES, string>> = { queued: 'PREPARING...', failed: 'RETRY' };

/** The PDF of a finished report. `content` is the report's Markdown, when the chat has it loaded. */
export default function ReportExportCard({ conversation, content = '', reportExport }: ReportExportCardProps) {
	const ofExport = { ...conversation, exportId: reportExport.id };
	const isReady = reportExport.status === 'ready';
	const { currentData = reportExport, error: readError, refetch } = useReportExportQuery(isReady ? skipToken : ofExport);
	const [requestAgain, { isLoading: isRequesting, isError: hasRetryFailed }] = useRetryReportExportMutation();
	const downloadOnReady = useRef(false);
	const current = isReady ? reportExport : currentData;
	const { status, reportMessageId } = current;

	useReloadWhile(status === 'queued', refetch);

	const readyUrl = status === 'ready' ? downloadUrl(ofExport) : null;
	useEffect(() => {
		if (readyUrl && downloadOnReady.current) {
			downloadOnReady.current = false;
			window.location.assign(readyUrl);
		}
	}, [readyUrl]);

	const retry = async () => {
		if (isRequesting) return;
		downloadOnReady.current = true;
		const { error } = await requestAgain(ofExport);
		if (error) downloadOnReady.current = false;
	};

	const isPreparing = status === 'queued' || status === 'waiting_for_report' || isRequesting;
	const shown = isPreparing ? 'queued' : status;
	const failure = hasRetryFailed ? 'Unable to prepare the PDF.' : readError && 'Unable to check the PDF status.';
	const { title, sections } = useMemo(() => reportOutline(content), [content]);
	const file = status === 'ready' && [
		current.filename,
		current.size !== null && fileSize(current.size),
		current.createdAt && dayInWords(current.createdAt),
	].filter(Boolean).join(' · ');

	return (
		<div id={reportMessageId ? `report-pdf-${reportMessageId}` : undefined}>
			<ActionCard
				label="REPORT PDF"
				title={current.title ?? title ?? 'Report'}
				description={file}
				status={STATUSES[shown]}
				error={failure || (shown === 'failed' && 'The PDF could not be created.')}
				buttons={readyUrl
					? <a href={readyUrl} className={BUTTON}><Download size={14} aria-hidden="true" />DOWNLOAD PDF</a>
					: (
						<button type="button" onClick={() => void retry()} disabled={isPreparing} className={BUTTON}>
							{shown !== 'failed' && <Download size={14} aria-hidden="true" />}
							{BUTTON_LABELS[shown]}
						</button>
					)}
			>
				{sections.length > 0 && (
					<CollapsibleSection title="Contents">
						<ul className="list-disc pl-5 space-y-1 text-fg-2 text-xs">
							{sections.map((section, index) => <li key={index}>{section}</li>)}
						</ul>
					</CollapsibleSection>
				)}
			</ActionCard>
		</div>
	);
}
