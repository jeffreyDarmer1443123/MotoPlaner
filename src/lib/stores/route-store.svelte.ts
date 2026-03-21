import { v4 as uuidv4 } from 'uuid';
import type { Waypoint, POI, RouteMeta, RouteSegment } from '$lib/types';
import { createRouteDoc, initializeNewRoute, type RouteDoc } from '$lib/collaboration/yjs-doc';
import { debouncedCalculateRoute, RateLimitError, DebounceCancelledError } from '$lib/services/routing';
import { sanitize } from '$lib/services/sanitize';

function assignWaypointTypes(waypoints: Waypoint[]): Waypoint[] {
	return waypoints.map((wp, i) => {
		let type = wp.type;
		if (i === 0) type = 'start';
		else if (i === waypoints.length - 1) type = 'end';
		else if (type === 'start' || type === 'end') type = 'via';
		return { ...wp, type };
	});
}

function readWaypointsFromYjs(yjsArray: any): Waypoint[] {
	const raw: Waypoint[] = [];
	for (let i = 0; i < yjsArray.length; i++) {
		const item = yjsArray.get(i);
		if (item && typeof item.toJSON === 'function') {
			raw.push(item.toJSON());
		} else if (item && typeof item === 'object') {
			raw.push({ ...item });
		}
	}
	return assignWaypointTypes(raw);
}

function readPoisFromYjs(yjsArray: any): POI[] {
	const result: POI[] = [];
	for (let i = 0; i < yjsArray.length; i++) {
		const item = yjsArray.get(i);
		if (item && typeof item.toJSON === 'function') {
			result.push(item.toJSON());
		} else if (item && typeof item === 'object') {
			result.push({ ...item });
		}
	}
	return result;
}

function readMetaFromYjs(yjsMap: any): RouteMeta {
	return {
		id: yjsMap.get('id') ?? '',
		name: yjsMap.get('name') ?? '',
		description: yjsMap.get('description') ?? '',
		created: yjsMap.get('created') ?? 0,
		updated: yjsMap.get('updated') ?? 0,
		avoidHighways: yjsMap.get('avoidHighways') ?? false
	};
}

export class RouteStore {
	waypoints: Waypoint[] = $state([]);
	pois: POI[] = $state([]);
	meta: RouteMeta = $state({
		id: '',
		name: '',
		description: '',
		created: 0,
		updated: 0,
		avoidHighways: false
	});
	segments: RouteSegment[] = $state([]);
	isCalculating: boolean = $state(false);
	routeError: string | null = $state(null);
	isLoaded: boolean = $state(false);

	private routeDoc: RouteDoc | null = null;

	get currentDoc(): RouteDoc | null {
		return this.routeDoc;
	}
	private waypointObserver: (() => void) | null = null;
	private poiObserver: (() => void) | null = null;
	private metaObserver: (() => void) | null = null;

	async load(routeId: string): Promise<void> {
		// Clean up previous doc
		this.destroy();

		this.routeDoc = createRouteDoc(routeId);

		// Wait for IndexedDB sync
		await new Promise<void>((resolve) => {
			this.routeDoc!.persistence.once('synced', () => resolve());
		});

		// Initialize if new route
		if (!this.routeDoc.meta.get('id')) {
			initializeNewRoute(this.routeDoc, routeId, 'Neue Route');
		}

		// Sync initial state
		this.syncFromYjs();

		// Set up observers
		this.waypointObserver = () => {
			this.syncWaypoints();
			this.recalculateRoute();
		};
		this.routeDoc.waypoints.observe(this.waypointObserver);

		this.poiObserver = () => {
			this.pois = readPoisFromYjs(this.routeDoc!.pois);
		};
		this.routeDoc.pois.observe(this.poiObserver);

		this.metaObserver = () => {
			const oldAvoidHighways = this.meta.avoidHighways;
			this.meta = readMetaFromYjs(this.routeDoc!.meta);
			// Recalculate route if avoidHighways setting changed
			if (this.meta.avoidHighways !== oldAvoidHighways && this.waypoints.length >= 2) {
				this.recalculateRoute();
			}
		};
		this.routeDoc.meta.observe(this.metaObserver);

		this.isLoaded = true;

		// Calculate initial route if waypoints exist
		if (this.waypoints.length >= 2) {
			this.recalculateRoute();
		}
	}

	private syncFromYjs(): void {
		if (!this.routeDoc) return;
		this.waypoints = readWaypointsFromYjs(this.routeDoc.waypoints);
		this.pois = readPoisFromYjs(this.routeDoc.pois);
		this.meta = readMetaFromYjs(this.routeDoc.meta);
	}

	private syncWaypoints(): void {
		if (!this.routeDoc) return;
		this.waypoints = readWaypointsFromYjs(this.routeDoc.waypoints);
	}

	private async recalculateRoute(): Promise<void> {
		if (this.waypoints.length < 2) {
			this.segments = [];
			return;
		}

		this.isCalculating = true;
		this.routeError = null;

		try {
			const points = this.waypoints.map((wp) => ({ lat: wp.lat, lng: wp.lng }));
			const newSegments = await debouncedCalculateRoute(points, {
				avoidHighways: this.meta.avoidHighways
			});

			// Assign waypoint IDs to segments
			for (let i = 0; i < newSegments.length; i++) {
				if (i < this.waypoints.length - 1) {
					newSegments[i].fromWaypointId = this.waypoints[i].id;
					newSegments[i].toWaypointId = this.waypoints[i + 1].id;
				}
			}

			this.segments = newSegments;
		} catch (err) {
			// Debounce cancelled — a newer calculation is already pending, don't touch state
			if (err instanceof DebounceCancelledError) {
				return;
			}
			if (err instanceof RateLimitError) {
				this.routeError = err.message;
			} else {
				this.routeError = 'Routenberechnung fehlgeschlagen.';
			}
			console.error('Route calculation error:', err);
		} finally {
			this.isCalculating = false;
		}
	}

	addWaypoint(lat: number, lng: number, name?: string): void {
		if (!this.routeDoc) return;

		const id = uuidv4();
		const count = this.routeDoc.waypoints.length;

		let type: 'start' | 'via' | 'end' = 'via';
		if (count === 0) type = 'start';
		else type = 'end';

		// If there was a previous "end", change it to "via"
		if (count > 0) {
			const lastIdx = count - 1;
			const last = this.routeDoc.waypoints.get(lastIdx);
			if (last) {
				const lastData = typeof last.toJSON === 'function' ? last.toJSON() : { ...last };
				if (lastData.type === 'end') {
					this.routeDoc.doc.transact(() => {
						this.routeDoc!.waypoints.delete(lastIdx);
						this.routeDoc!.waypoints.insert(lastIdx, [{ ...lastData, type: 'via' }]);
					});
				}
			}
		}

		const waypoint: Waypoint = {
			id,
			lat,
			lng,
			type,
			name: name ? sanitize(name) : `Wegpunkt ${count + 1}`,
			notes: ''
		};

		this.routeDoc.waypoints.push([waypoint]);
		this.touchUpdated();
	}

	/**
	 * Insert a waypoint at the position along the route where it fits best.
	 * Finds the segment closest to the given point and inserts between those waypoints.
	 */
	insertWaypointAlongRoute(lat: number, lng: number, name?: string): void {
		if (!this.routeDoc) return;

		const count = this.routeDoc.waypoints.length;
		if (count < 2 || this.segments.length === 0) {
			// Not enough waypoints for a route — just append
			this.addWaypoint(lat, lng, name);
			return;
		}

		// Find which segment is closest to the new point
		let bestSegIdx = 0;
		let bestDist = Infinity;

		for (let s = 0; s < this.segments.length; s++) {
			const seg = this.segments[s];
			for (const [pLat, pLng] of seg.geometry) {
				const d = Math.sqrt((lat - pLat) ** 2 + (lng - pLng) ** 2);
				if (d < bestDist) {
					bestDist = d;
					bestSegIdx = s;
				}
			}
		}

		// Insert after the "from" waypoint of that segment (= index bestSegIdx + 1)
		const insertIdx = bestSegIdx + 1;

		const id = uuidv4();
		const waypoint: Waypoint = {
			id,
			lat,
			lng,
			type: 'via',
			name: name ? sanitize(name) : `Wegpunkt ${count + 1}`,
			notes: ''
		};

		this.routeDoc.doc.transact(() => {
			this.routeDoc!.waypoints.insert(insertIdx, [waypoint]);
		});

		this.touchUpdated();
	}

	moveWaypoint(id: string, lat: number, lng: number): void {
		if (!this.routeDoc) return;

		const idx = this.findWaypointIndex(id);
		if (idx === -1) return;

		const existing = this.routeDoc.waypoints.get(idx);
		const data = typeof existing.toJSON === 'function' ? existing.toJSON() : { ...existing };

		this.routeDoc.doc.transact(() => {
			this.routeDoc!.waypoints.delete(idx);
			this.routeDoc!.waypoints.insert(idx, [{ ...data, lat, lng }]);
		});

		this.touchUpdated();
	}

	removeWaypoint(id: string): void {
		if (!this.routeDoc) return;

		const idx = this.findWaypointIndex(id);
		if (idx === -1) return;

		this.routeDoc.waypoints.delete(idx);
		this.touchUpdated();
	}

	reorderWaypoints(fromIndex: number, toIndex: number): void {
		if (!this.routeDoc) return;
		if (fromIndex === toIndex) return;

		const item = this.routeDoc.waypoints.get(fromIndex);
		const data = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };

		this.routeDoc.doc.transact(() => {
			this.routeDoc!.waypoints.delete(fromIndex);
			const insertIdx = fromIndex < toIndex ? toIndex - 1 : toIndex;
			this.routeDoc!.waypoints.insert(insertIdx, [data]);
		});

		this.touchUpdated();
	}

	addPOI(poi: Omit<POI, 'id'>): void {
		if (!this.routeDoc) return;

		const newPoi: POI = {
			id: uuidv4(),
			lat: poi.lat,
			lng: poi.lng,
			type: poi.type,
			name: sanitize(poi.name),
			notes: sanitize(poi.notes)
		};

		this.routeDoc.pois.push([newPoi]);
		this.touchUpdated();
	}

	removePOI(id: string): void {
		if (!this.routeDoc) return;

		for (let i = 0; i < this.routeDoc.pois.length; i++) {
			const item = this.routeDoc.pois.get(i);
			const data = typeof item.toJSON === 'function' ? item.toJSON() : item;
			if (data.id === id) {
				this.routeDoc.pois.delete(i);
				break;
			}
		}

		this.touchUpdated();
	}

	updateMeta(partial: Partial<RouteMeta>): void {
		if (!this.routeDoc) return;

		this.routeDoc.doc.transact(() => {
			for (const [key, value] of Object.entries(partial)) {
				if (key === 'name' || key === 'description') {
					this.routeDoc!.meta.set(key, sanitize(value as string));
				} else {
					this.routeDoc!.meta.set(key, value);
				}
			}
			this.routeDoc!.meta.set('updated', Date.now());
		});
	}

	undo(): void {
		this.routeDoc?.undoManager.undo();
	}

	redo(): void {
		this.routeDoc?.undoManager.redo();
	}

	get totalDistance(): number {
		return this.segments.reduce((sum, s) => sum + s.distance, 0);
	}

	get totalDuration(): number {
		return this.segments.reduce((sum, s) => sum + s.duration, 0);
	}

	destroy(): void {
		if (this.routeDoc) {
			if (this.waypointObserver) {
				this.routeDoc.waypoints.unobserve(this.waypointObserver);
			}
			if (this.poiObserver) {
				this.routeDoc.pois.unobserve(this.poiObserver);
			}
			if (this.metaObserver) {
				this.routeDoc.meta.unobserve(this.metaObserver);
			}
			this.routeDoc.destroy();
			this.routeDoc = null;
		}
		this.isLoaded = false;
		this.waypoints = [];
		this.pois = [];
		this.segments = [];
		this.routeError = null;
	}

	private findWaypointIndex(id: string): number {
		if (!this.routeDoc) return -1;
		for (let i = 0; i < this.routeDoc.waypoints.length; i++) {
			const item = this.routeDoc.waypoints.get(i);
			const data = typeof item.toJSON === 'function' ? item.toJSON() : item;
			if (data.id === id) return i;
		}
		return -1;
	}

	private touchUpdated(): void {
		if (!this.routeDoc) return;
		this.routeDoc.meta.set('updated', Date.now());
	}
}

export const routeStore = new RouteStore();
