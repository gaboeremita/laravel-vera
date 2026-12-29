import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { dayInWords } from '../../utils/dates.js';
import { fileSize } from '../../utils/fileSize.js';
import { reportOutline } from '../../utils/reportOutline.js';
import ActionCard from '../common/ActionCard.jsx';
import CollapsibleSection from '../common/CollapsibleSection.jsx';

const NOT_CREATED = { label: 'not created yet', color: 'text-fg-3' };
const STATUSES = {
	queued: { label: 'preparing', color: 'text-accent' },
	ready: { label: 'ready', color: 'text-success' },
	failed: { label: 'failed', color: 'text-danger' },
};
const BUTTON = 'button-primary inline-flex items-center gap-2 text-[0.7rem]';
const BUTTON_LABELS = { queued: 'PREPARING...', failed: 'RETRY' };

/** The PDF of a finished report. `content` is the report's Markdown, when the chat has it loaded. */
export default function ReportExportCard({ assistantId, conversationId, reportMessageId, content = '', reportExport = null }) {
	const [previousExport, setPreviousExport] = useState(reportExport);
	const [exportState, setExportState] = useState(reportExport);
	const [error, setError] = useState('');
	const [isRequesting, setIsRequesting] = useState(false);
	const downloadOnReady = useRef(false);
	const identifiers = { assistant: assistantId, conversation: conversationId };
	const exportId = exportState?.id;
	const status = exportState?.status;
	const statusUrl = status === 'queued' ? route('conversations.reportExports.show', { ...identifiers, reportExport: exportId }) : null;
	const downloadUrl = (id) => route('conversations.reportExports.download', { ...identifiers, reportExport: id });

	if (reportExport !== previousExport) {
		setPreviousExport(reportExport);
		if (reportExport && (reportExport.id !== exportId || reportExport.status === 'ready')) setExportState(reportExport);
	}

	useEffect(() => {
		if (!statusUrl) return undefined;
		let cancelled = false;
		let timer;
		const refresh = async () => {
			try {
				const data = await readJson(await api.get(statusUrl));
				if (cancelled) return;
				setExportState(data);
				setError('');
				if (data.status === 'queued') timer = setTimeout(refresh, 3000);
			} catch {
				if (cancelled) return;
				setError('Unable to check the PDF status.');
				timer = setTimeout(refresh, 8000);
			}
		};
		timer = setTimeout(refresh, 1000);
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

	const request = async () => {
		if (isRequesting) return;
		setIsRequesting(true);
		setError('');
		downloadOnReady.current = true;
		try {
			const requestUrl = status === 'failed'
				? route('conversations.reportExports.retry', { ...identifiers, reportExport: exportId })
				: route('conversations.reportExports.store', { ...identifiers, message: reportMessageId });
			setExportState(await readJson(await api.post(requestUrl, {})));
		} catch {
			downloadOnReady.current = false;
			setError('Unable to prepare the PDF.');
		} finally {
			setIsRequesting(false);
		}
	};

	const isPreparing = status === 'queued' || isRequesting;
	const shown = isPreparing ? 'queued' : status;
	const { title, sections } = useMemo(() => reportOutline(content), [content]);
	const file = status === 'ready' && [
		exportState.filename,
		exportState.size !== null && fileSize(exportState.size),
		dayInWords(exportState.createdAt),
	].filter(Boolean).join(' · ');

	return (
		<div id={reportMessageId ? `report-pdf-${reportMessageId}` : undefined}>
			<ActionCard
				label="REPORT PDF"
				title={exportState?.title ?? title ?? 'Report'}
				description={file}
				status={STATUSES[shown] ?? NOT_CREATED}
				error={error || (shown === 'failed' && 'The PDF could not be created.')}
				buttons={readyUrl
					? <a href={readyUrl} className={BUTTON}><Download size={14} aria-hidden="true" />DOWNLOAD PDF</a>
					: (
						<button type="button" onClick={request} disabled={isPreparing} className={BUTTON}>
							{shown !== 'failed' && <Download size={14} aria-hidden="true" />}
							{BUTTON_LABELS[shown] ?? 'DOWNLOAD PDF'}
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
