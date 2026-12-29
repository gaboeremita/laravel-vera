import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { pageMarginStyles, printTableLayout } from './reportDocument.js';
import ReportPrint from './ReportPrint.jsx';
import '@fontsource-variable/instrument-sans';
import './print.css';

const LOGO_BOX = { width: 210, height: 36 };

async function logoSize(logo) {
	const image = new Image();
	image.src = logo;
	await image.decode();
	const scale = Math.min(LOGO_BOX.width / image.naturalWidth, LOGO_BOX.height / image.naturalHeight);
	return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
}

window.reportReady = (async () => {
	const response = await fetch('./document.json');
	if (!response.ok) throw new Error('Report document could not be loaded.');
	const report = await response.json();
	if (typeof report.markdown !== 'string' || !report.markdown.trim()) throw new Error('The saved report has no content.');
	document.title = report.title;
	const margins = document.createElement('style');
	margins.textContent = pageMarginStyles(report, report.brand.logo ? await logoSize(report.brand.logo) : null);
	document.head.append(margins);
	const root = createRoot(document.getElementById('report'));
	flushSync(() => root.render(<ReportPrint document={report} />));
	if (!document.querySelector('main')?.textContent.trim()) throw new Error('The report could not be rendered.');
	const landscape = printTableLayout([...document.querySelectorAll('main table')]);
	document.documentElement.classList.toggle('landscape', landscape);
	await document.fonts.ready;
	await Promise.all(Array.from(document.images, (image) => image.decode()));
	while (document.querySelector('.report-chart[data-expects-plot]:not(:has(svg.recharts-surface))')) {
		await new Promise(requestAnimationFrame);
	}
	await new Promise(requestAnimationFrame);
	return true;
})();
