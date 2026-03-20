import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import type { RouteListItem, Waypoint } from '$lib/types';

const DB_NAME = 'motoplaner-routes';

export interface RouteDoc {
	doc: Y.Doc;
	meta: Y.Map<any>;
	waypoints: Y.Array<any>;
	pois: Y.Array<any>;
	undoManager: Y.UndoManager;
	persistence: IndexeddbPersistence;
	destroy: () => void;
}

export function createRouteDoc(routeId: string): RouteDoc {
	const doc = new Y.Doc();
	const meta = doc.getMap('meta');
	const waypoints = doc.getArray('waypoints');
	const pois = doc.getArray('pois');

	const persistence = new IndexeddbPersistence(`${DB_NAME}-${routeId}`, doc);

	const undoManager = new Y.UndoManager([waypoints, pois], {
		trackedOrigins: new Set([null])
	});

	const destroy = () => {
		undoManager.destroy();
		persistence.destroy();
		doc.destroy();
	};

	return { doc, meta, waypoints, pois, undoManager, persistence, destroy };
}

export function initializeNewRoute(
	routeDoc: RouteDoc,
	routeId: string,
	name: string
): void {
	const { meta } = routeDoc;
	const now = Date.now();

	if (!meta.get('id')) {
		meta.set('id', routeId);
		meta.set('name', name);
		meta.set('description', '');
		meta.set('created', now);
		meta.set('updated', now);
		meta.set('avoidHighways', false);
	}
}

export async function getRouteList(): Promise<RouteListItem[]> {
	// Read all IndexedDB databases that match our pattern
	const items: RouteListItem[] = [];

	try {
		const databases = await indexedDB.databases();
		const routeDbs = databases.filter(
			(db) => db.name && db.name.startsWith(`${DB_NAME}-`)
		);

		for (const dbInfo of routeDbs) {
			if (!dbInfo.name) continue;
			const routeId = dbInfo.name.replace(`${DB_NAME}-`, '');

			try {
				const doc = new Y.Doc();
				const persistence = new IndexeddbPersistence(dbInfo.name, doc);

				await new Promise<void>((resolve) => {
					persistence.once('synced', () => resolve());
				});

				const meta = doc.getMap('meta');
				const waypoints = doc.getArray('waypoints');

				items.push({
					id: routeId,
					name: (meta.get('name') as string) || 'Unbenannte Route',
					updated: (meta.get('updated') as number) || 0,
					waypointCount: waypoints.length
				});

				persistence.destroy();
				doc.destroy();
			} catch (err) {
				console.error(`Failed to read route ${routeId}:`, err);
			}
		}
	} catch {
		// indexedDB.databases() may not be available in all browsers
		console.warn('Could not enumerate IndexedDB databases');
	}

	// Sort by most recently updated
	items.sort((a, b) => b.updated - a.updated);
	return items;
}
