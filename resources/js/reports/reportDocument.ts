import type { Chart } from '../utils/charts.ts';
import { dayInWords } from '../utils/dates.ts';

/** Whose name, logo and colors a report has. The logo is a data URI. */
export interface ReportBrand {
	name: string;
	logo: string | null;
	logoIncludesName: boolean;
	darkLogo: boolean;
	mainColor: string | null;
	secondColor: string | null;
	thirdColor: string | null;
}

/** A report as BuildReportDocument makes it on the server. */
export interface ReportDocument {
	title: string;
	markdown: string;
	charts: Chart[];
	preparedFor: string;
	writtenAt: string;
	brand: ReportBrand;
}

/** The space a logo takes on the page, in pixels. */
export interface LogoSize {
	width: number;
	height: number;
}

const HEX = /^#[0-9a-f]{6}$/i;
const brandColor = (value: string | null, fallback: string) => value !== null && HEX.test(value) ? value : fallback;

export function reportColors(brand: Pick<ReportBrand, 'mainColor' | 'secondColor' | 'thirdColor'>): Record<string, string> {
	return {
		'--brand-primary': brandColor(brand.mainColor, '#315b83'),
		'--brand-secondary': brandColor(brand.secondColor, '#18212c'),
		'--brand-tertiary': brandColor(brand.thirdColor, '#418078'),
	};
}

/** Text as a CSS string, with the characters that could end it escaped. */
function cssString(text: string) {
	return `"${text.replace(/["\\<\p{Cc}]/gu, (character) => `\\${character.charCodeAt(0).toString(16)} `)}"`;
}

/** What every page repeats: the logo, who the report is for and its date above, the title below. */
export function pageMarginStyles({ title, preparedFor, writtenAt, brand }: Omit<ReportDocument, 'markdown' | 'charts'>, logoSize: LogoSize | null): string {
	const inset = brand.darkLogo ? 10 : 0;
	const logo = logoSize && `url("${brand.logo}") no-repeat ${inset}px calc(100% - 11px) / ${logoSize.width}px ${logoSize.height}px`;
	const strip = brand.darkLogo && 'linear-gradient(#18212c, #18212c) no-repeat 0 100% / 100% 58px';

	return `@page {
	@top-left {
		content: ${logo && brand.logoIncludesName ? '""' : cssString(brand.name)};
		background: ${[logo, strip].filter(Boolean).join(', ') || 'none'};
		padding-left: ${logoSize ? inset + logoSize.width + 10 : 0}px;
		${strip ? 'color: white;' : ''}
	}
	@top-right {
		content: ${cssString(`Prepared for ${preparedFor}`)} "\\a" ${cssString(dayInWords(writtenAt))};
		${strip ? `background: ${strip}; padding-right: ${inset}px; color: white;` : ''}
	}
	@bottom-left { content: ${cssString(title)}; }
}`;
}

export function tableColumnGroups(columns: number, perPage: number): number[][] {
	if (columns <= perPage) return [Array.from({ length: columns }, (_, index) => index)];
	const groups: number[][] = [];
	for (let start = 1; start < columns; start += perPage - 1) {
		groups.push([0, ...Array.from({ length: Math.min(perPage - 1, columns - start) }, (_, index) => start + index)]);
	}
	return groups;
}

export function printTableLayout(tables: HTMLTableElement[]): boolean {
	const landscape = tables.some((table) => (table.rows[0]?.cells.length ?? 0) > 7);
	for (const table of tables) {
		const groups = tableColumnGroups(table.rows[0]?.cells.length ?? 0, 9);
		if (groups.length < 2) continue;
		const ids = new Set<string>();
		for (const group of groups) {
			const copy = table.cloneNode(true) as HTMLTableElement;
			const kept = new Set(group);
			for (const row of copy.rows) {
				Array.from(row.cells).reverse().forEach((cell) => {
					if (!kept.has(cell.cellIndex)) cell.remove();
				});
			}
			for (const element of copy.querySelectorAll('[id]')) {
				if (ids.has(element.id)) element.removeAttribute('id');
				else ids.add(element.id);
			}
			table.before(copy);
		}
		table.remove();
	}
	return landscape;
}
