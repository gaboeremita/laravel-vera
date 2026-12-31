type UsageValue = string | number | boolean | null | TokenUsage;

/** What a model call used, with the fields its provider reports. */
export interface TokenUsage {
	[key: string]: UsageValue;
}

function addUsage(totals: TokenUsage, usage: TokenUsage): TokenUsage {
	for (const [key, value] of Object.entries(usage)) {
		if (typeof value === 'number') {
			totals[key] = ((totals[key] ?? 0) as number) + value;
		} else if (value !== null && typeof value === 'object') {
			totals[key] = addUsage((totals[key] ?? {}) as TokenUsage, value);
		}
	}

	return totals;
}

function sumUsage(usageCalls: TokenUsage[]) {
	return usageCalls.reduce<TokenUsage>((totals, usage) => addUsage(totals, usage), {});
}

function orderUsageEntries(usage: TokenUsage): [string, UsageValue][] {
	const detailsKeyOf = (key: string) => `${key}_details`;
	const isAttachedDetails = (key: string) => key.endsWith('_details') && key.slice(0, -'_details'.length) in usage;

	return Object.entries(usage).flatMap<[string, UsageValue]>(([key, value]) => {
		if (isAttachedDetails(key)) {
			return [];
		}

		const details = usage[detailsKeyOf(key)];

		return details === undefined ? [[key, value]] : [[key, value], [detailsKeyOf(key), details]];
	});
}

function formatUsageValue(value: Exclude<UsageValue, TokenUsage>) {
	return typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 10 }) : String(value);
}

function formatUsageLines(usage: TokenUsage, depth: number): string {
	const indent = '  '.repeat(depth);

	return orderUsageEntries(usage)
		.map(([key, value]) => (value !== null && typeof value === 'object'
			? `${indent}${key}\n${formatUsageLines(value, depth + 1)}`
			: `${indent}${key}: ${formatUsageValue(value)}`))
		.join('\n');
}

/** What the model calls of a reply used, one by one and added up. */
export function formatUsage(usageCalls: TokenUsage[]): string {
	const [first] = usageCalls;
	if (first && usageCalls.length === 1) {
		return formatUsageLines(first, 0);
	}

	const calls = usageCalls.map((usage, index) => `Call ${index + 1}\n${formatUsageLines(usage, 1)}`);

	return [...calls, `Total\n${formatUsageLines(sumUsage(usageCalls), 1)}`].join('\n\n');
}
