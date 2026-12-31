import { createContext } from 'react';
import type { AddToast } from '../hooks/useToast.ts';

/** What a program asked for, and how many rows it got or why it got none. */
export interface ProgramRequest {
	function: string;
	arguments: Record<string, unknown>;
	rows?: number;
	error?: string;
}

/** Something an assistant read, as they read it. */
export interface Source {
	id: string;
	name: string;
	request: Record<string, unknown>;
	contents: unknown[];
	document: string | null;
	programRequests: ProgramRequest[];
	passage: string | null;
}

export interface Sources {
	loadSource: (sourceId: string) => Promise<Source | null>;
	addToast: AddToast;
}

/** How the texts below open the sources they cite: what useSources returns, or null where sources can't be opened. */
export const SourcesContext = createContext<Sources | null>(null);
