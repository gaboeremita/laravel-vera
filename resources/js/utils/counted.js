/** A number with its noun, such as 1 document or 3 documents. */
export function counted(count, singular, plural = `${singular}s`) {
	return `${count} ${count === 1 ? singular : plural}`;
}
