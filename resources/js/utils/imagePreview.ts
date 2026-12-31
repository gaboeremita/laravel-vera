export function previewUrlOf(image: Blob): string {
	return encodeURI(URL.createObjectURL(image));
}
