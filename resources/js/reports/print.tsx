import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { pageMarginStyles, printTableLayout } from './reportDocument.ts';
import type { LogoSize, ReportDocument } from './reportDocument.ts';
import ReportPrint from './ReportPrint.tsx';
import '@fontsource-variable/instrument-sans';
import './print.css';

declare global {
	interface Window {
		/** Resolves to true once the report is drawn and can be printed. render-pdf.mts waits for it. */
		reportReady: Promise<boolean>;
	}
}

const LOGO_BOX: LogoSize = { width: 210, height: 36 };

async function logoSize(logo: string): Promise<LogoSize> {
	const image = new Image();
	image.src = logo;
	await image.decode();
	const scale = Math.min(LOGO_BOX.width / image.naturalWidth, LOGO_BOX.height / image.naturalHeight);
	return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
}

window.reportReady = (async () => {
	const response = await fetch('./document.json');
	if (!response.ok) throw new Error('Report document could not be loaded.');
	const report = await response.json() as ReportDocument;
	if (typeof report.markdown !== 'string' || !report.markdown.trim()) throw new Error('The saved report has no content.');
	document.title = report.title;
	const margins = document.createElement('style');
	margins.textContent = pageMarginStyles(report, report.brand.logo ? await logoSize(report.brand.logo) : null);
	document.head.append(margins);
	const container = document.getElementById('report');
	if (!container) throw new Error('The print view has no element for the report.');
	const root = createRoot(container);
	flushSync(() => root.render(<ReportPrint document={report} />));
	if (!document.querySelector('main')?.textContent.trim()) throw new Error('The report could not be rendered.');
	const landscape = printTableLayout([...document.querySelectorAll<HTMLTableElement>('main table')]);
	document.documentElement.classList.toggle('landscape', landscape);
	await document.fonts.ready;
	await Promise.all(Array.from(document.images, (image) => image.decode()));
	while (document.querySelector('.report-chart[data-expects-plot]:not(:has(svg.recharts-surface))')) {
		await new Promise(requestAnimationFrame);
	}
	await new Promise(requestAnimationFrame);
	return true;
})();
