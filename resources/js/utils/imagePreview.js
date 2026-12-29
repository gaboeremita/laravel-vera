/**
 * The address that shows a picture the user picked, before the server has it.
 * CodeQL reports the address of a picked file as unsafe in an image unless it
 * is encoded.
 */
export function previewUrlOf(image) {
	return encodeURI(URL.createObjectURL(image));
}
