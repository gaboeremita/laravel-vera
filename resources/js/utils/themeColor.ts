export function themeColor(variable: string, fallback: string): string {
	const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
	return value || fallback;
}

let probe: CanvasRenderingContext2D | null = null;

/**
 * A theme colour as sRGB components from 0 to 1. Themes write colours as
 * oklch() or hex, which three.js cannot parse, so a canvas resolves them.
 */
export function themeRgb(variable: string, fallback: string): [red: number, green: number, blue: number] {
	probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!probe) throw new Error('A 2D canvas is needed to read the theme colours');
	probe.clearRect(0, 0, 1, 1);
	probe.fillStyle = fallback;
	probe.fillStyle = themeColor(variable, fallback);
	probe.fillRect(0, 0, 1, 1);
	const [red = 0, green = 0, blue = 0] = probe.getImageData(0, 0, 1, 1).data;
	return [red / 255, green / 255, blue / 255];
}
