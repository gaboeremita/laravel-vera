import type { Config } from 'ziggy-js';

declare module 'ziggy-js' {
	interface TypeConfig {
		strictRouteNames: true;
	}
}

declare module './ziggy.js' {
	export const Ziggy: Config;
}

declare global {
	/** Where `route()` finds the routes. */
	var Ziggy: Config;
}
