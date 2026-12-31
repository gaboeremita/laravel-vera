interface ReportOutline {
	title: string | null;
	sections: string[];
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** The title and section headings of a report's Markdown, skipping code blocks. */
export function reportOutline(markdown: string): ReportOutline {
	let fence: string | null = null;
	let title: string | null = null;
	const sections: string[] = [];
	for (const line of markdown.split(/\r?\n/)) {
		const marker: string | undefined = line.match(FENCE)?.[1];
		if (fence) {
			if (marker?.startsWith(fence)) fence = null;
			continue;
		}
		if (marker) {
			fence = marker;
			continue;
		}
		const [, level, text = ''] = line.match(/^(#{1,2}) +(.+?)(?: +#+)? *$/) ?? [];
		if (!level) continue;
		const heading = text.replace(/[*`]/g, '');
		if (level === '##') sections.push(heading);
		else title ??= heading;
	}
	return { title, sections };
}
