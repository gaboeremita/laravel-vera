import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { route } from 'ziggy-js';
import type { ReportExport } from '../../types/chat.ts';
import { api, readJson } from '../../utils/api.ts';
import { dayInWords } from '../../utils/dates.ts';
import { fileSize } from '../../utils/fileSize.ts';
import { reportOutline } from '../../utils/reportOutline.ts';
import ActionCard from '../common/ActionCard.tsx';
import CollapsibleSection from '../common/CollapsibleSection.tsx';

interface ReportExportCardProps {
	assistantId: number | string;
	conversationId: number | string;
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
export default function ReportExportCard({ assistantId, conversationId, content = '', reportExport }: ReportExportCardProps) {
	const [previousExport, setPreviousExport] = useState(reportExport);
	const [exportState, setExportState] = useState(reportExport);
	const [error, setError] = useState('');
	const [isRequesting, setIsRequesting] = useState(false);
	const downloadOnReady = useRef(false);
	const identifiers = { assistant: assistantId, conversation: conversationId };
	const { id: exportId, status, reportMessageId } = exportState;
	const statusUrl = status === 'queued' ? route('conversations.reportExports.show', { ...identifiers, reportExport: exportId }) : null;
	const downloadUrl = (id: number) => route('conversations.reportExports.download', { ...identifiers, reportExport: id });

	if (reportExport !== previousExport) {
		setPreviousExport(reportExport);
		if (reportExport.id !== exportId || reportExport.status === 'ready') setExportState(reportExport);
	}

	useEffect(() => {
		if (!statusUrl) return undefined;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const refresh = async () => {
			try {
				const data = await readJson<ReportExport>(await api.get(statusUrl));
				if (cancelled) return;
				setExportState(data);
				setError('');
				if (data.status === 'queued') timer = setTimeout(() => void refresh(), 3000);
			} catch {
				if (cancelled) return;
				setError('Unable to check the PDF status.');
				timer = setTimeout(() => void refresh(), 8000);
			}
		};
		timer = setTimeout(() => void refresh(), 1000);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [statusUrl]);

	const readyUrl = status === 'ready' ? downloadUrl(exportId) : null;
	useEffect(() => {
		if (readyUrl && downloadOnReady.current) {
			downloadOnReady.current = false;
			window.location.assign(readyUrl);
		}
	}, [readyUrl]);

	const retry = async () => {
		if (isRequesting) return;
		setIsRequesting(true);
		setError('');
		downloadOnReady.current = true;
		try {
			const requestUrl = route('conversations.reportExports.retry', { ...identifiers, reportExport: exportId });
			setExportState(await readJson<ReportExport>(await api.post(requestUrl, {})));
		} catch {
			downloadOnReady.current = false;
			setError('Unable to prepare the PDF.');
		} finally {
			setIsRequesting(false);
		}
	};

	const isPreparing = status === 'queued' || status === 'waiting_for_report' || isRequesting;
	const shown = isPreparing ? 'queued' : status;
	const { title, sections } = useMemo(() => reportOutline(content), [content]);
	const file = status === 'ready' && [
		exportState.filename,
		exportState.size !== null && fileSize(exportState.size),
		exportState.createdAt && dayInWords(exportState.createdAt),
	].filter(Boolean).join(' · ');

	return (
		<div id={reportMessageId ? `report-pdf-${reportMessageId}` : undefined}>
			<ActionCard
				label="REPORT PDF"
				title={exportState.title ?? title ?? 'Report'}
				description={file}
				status={STATUSES[shown]}
				error={error || (shown === 'failed' && 'The PDF could not be created.')}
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
