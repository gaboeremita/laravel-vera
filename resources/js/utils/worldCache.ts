/**
 * Things worked out from a file that never changes once uploaded (uploads get
 * new paths), kept in the browser between visits: parsed pose clips, walkable
 * grids and floor maps. Every read and write is best effort; a private window
 * or a full disk only means the work is done again.
 */
const DB_NAME = 'vera-world-cache';
const VERSION = 1;
export const STORES = { poseClips: 'pose-clips', navigation: 'navigation', floorMaps: 'floor-maps' } as const;

type StoreName = typeof STORES[keyof typeof STORES];

interface MappedLayout {
	floors?: unknown[];
	zones?: { id: string; floorId: string | null; outline: unknown }[];
}

let database: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
	if (database) return database;
	database = new Promise<IDBDatabase | null>((resolve) => {
		try {
			const request = globalThis.indexedDB?.open(DB_NAME, VERSION);
			if (!request) {
				resolve(null);
				return;
			}
			request.onupgradeneeded = () => {
				for (const store of Object.values(STORES)) {
					if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
				}
			};
			request.onsuccess = () => { resolve(request.result); };
			request.onerror = () => { resolve(null); };
		} catch {
			resolve(null);
		}
	});
	return database;
}

export async function readCached<Value>(store: StoreName, key: string): Promise<Value | null> {
	const db = await openDatabase();
	if (!db) return null;
	return new Promise<Value | null>((resolve) => {
		try {
			const request = db.transaction(store).objectStore(store).get(key) as IDBRequest<Value | undefined>;
			request.onsuccess = () => { resolve(request.result ?? null); };
			request.onerror = () => { resolve(null); };
		} catch {
			resolve(null);
		}
	});
}

export async function writeCached(store: StoreName, key: string, value: unknown): Promise<void> {
	const db = await openDatabase();
	if (!db) return;
	try {
		db.transaction(store, 'readwrite').objectStore(store).put(value, key);
	} catch {
		// A full or blocked store only costs doing the work again next visit.
	}
}

function hashText(text: string) {
	let hash = 5381;
	for (let index = 0; index < text.length; index++) hash = ((hash * 33) ^ text.charCodeAt(index)) >>> 0;
	return hash.toString(36);
}

/** The key a world's walkable grid is kept under: its file, the grid's extent and the probing version. */
export function navigationCacheKey(fileUrl: string | null | undefined, options: unknown, version: number): string | null {
	if (!fileUrl) return null;
	return `${fileUrl}|v${version}|${hashText(JSON.stringify(options))}`;
}

/** The key a world's floor maps are kept under: its file and the floors and zones that frame each map. */
export function floorMapCacheKey(fileUrl: string | null | undefined, layout: MappedLayout | null | undefined, version: number): string | null {
	if (!fileUrl) return null;
	const frame = { floors: layout?.floors ?? [], zones: (layout?.zones ?? []).map((zone) => [zone.id, zone.floorId, zone.outline]) };
	return `${fileUrl}|v${version}|${hashText(JSON.stringify(frame))}`;
}
