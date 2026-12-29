import { dayInWords } from '../utils/dates.js';

const HEX = /^#[0-9a-f]{6}$/i;
const brandColor = (value, fallback) => HEX.test(value ?? '') ? value : fallback;

export function reportColors(brand) {
	return {
		'--brand-primary': brandColor(brand.mainColor, '#315b83'),
		'--brand-secondary': brandColor(brand.secondColor, '#18212c'),
		'--brand-tertiary': brandColor(brand.thirdColor, '#418078'),
	};
}

/** Text as a CSS string, with the characters that could end it escaped. */
function cssString(text) {
	return `"${text.replace(/["\\<\p{Cc}]/gu, (character) => `\\${character.codePointAt(0).toString(16)} `)}"`;
}

/** What every page repeats: the logo, who the report is for and its date above, the title below. */
export function pageMarginStyles({ title, preparedFor, writtenAt, brand }, logoSize) {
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

export function tableColumnGroups(columns, perPage) {
	if (columns <= perPage) return [Array.from({ length: columns }, (_, index) => index)];
	const groups = [];
	for (let start = 1; start < columns; start += perPage - 1) {
		groups.push([0, ...Array.from({ length: Math.min(perPage - 1, columns - start) }, (_, index) => start + index)]);
	}
	return groups;
}

export function printTableLayout(tables) {
	const landscape = tables.some((table) => table.rows[0]?.cells.length > 7);
	for (const table of tables) {
		const groups = tableColumnGroups(table.rows[0]?.cells.length ?? 0, 9);
		if (groups.length < 2) continue;
		const ids = new Set();
		for (const group of groups) {
			const copy = table.cloneNode(true);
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
