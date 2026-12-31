const UNITS = ['B', 'KB', 'MB', 'GB'];

/** A size in bytes in its largest unit, such as 12.3 KB. */
export function fileSize(bytes: number): string {
	const unit = Math.min(Math.floor(Math.log2(Math.max(bytes, 1)) / 10), UNITS.length - 1);

	return `${Number((bytes / 1024 ** unit).toFixed(1))} ${UNITS[unit]}`;
}
