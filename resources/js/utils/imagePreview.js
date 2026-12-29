export function previewUrlOf(image) {
	return encodeURI(URL.createObjectURL(image));
}
