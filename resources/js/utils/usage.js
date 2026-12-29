function addUsage(totals, usage) {
	for (const [key, value] of Object.entries(usage)) {
		if (typeof value === 'number') {
			totals[key] = (totals[key] ?? 0) + value;
		} else if (value !== null && typeof value === 'object') {
			totals[key] = addUsage(totals[key] ?? {}, value);
		}
	}

	return totals;
}

function sumUsage(usageCalls) {
	return usageCalls.reduce((totals, usage) => addUsage(totals, usage), {});
}

function orderUsageEntries(usage) {
	const detailsKeyOf = (key) => `${key}_details`;
	const isAttachedDetails = (key) => key.endsWith('_details') && key.slice(0, -'_details'.length) in usage;

	return Object.entries(usage).flatMap(([key, value]) => {
		if (isAttachedDetails(key)) {
			return [];
		}

		return detailsKeyOf(key) in usage ? [[key, value], [detailsKeyOf(key), usage[detailsKeyOf(key)]]] : [[key, value]];
	});
}

function formatUsageValue(value) {
	return typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 10 }) : String(value);
}

function formatUsageLines(usage, depth) {
	const indent = '  '.repeat(depth);

	return orderUsageEntries(usage)
		.map(([key, value]) => (value !== null && typeof value === 'object'
			? `${indent}${key}\n${formatUsageLines(value, depth + 1)}`
			: `${indent}${key}: ${formatUsageValue(value)}`))
		.join('\n');
}

/** What the model calls of a reply used, one by one and added up. */
export function formatUsage(usageCalls) {
	if (usageCalls.length === 1) {
		return formatUsageLines(usageCalls[0], 0);
	}

	const calls = usageCalls.map((usage, index) => `Call ${index + 1}\n${formatUsageLines(usage, 1)}`);

	return [...calls, `Total\n${formatUsageLines(sumUsage(usageCalls), 1)}`].join('\n\n');
}
