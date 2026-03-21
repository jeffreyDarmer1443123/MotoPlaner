import type { RouteSegment } from '$lib/types';

const OVERPASS_API = 'https://overpass-api.de/api/interpreter';

export interface OverpassPOI {
	lat: number;
	lng: number;
	type: 'fuel' | 'rest' | 'sight' | 'hotel' | 'custom';
	name: string;
	/** Distance from route start in km (only set when searched along route) */
	distanceFromStart?: number;
}

/**
 * Search for POIs within the given bounding box.
 */
export async function searchPOIs(
	bounds: { south: number; west: number; north: number; east: number },
	types: ('fuel' | 'rest' | 'sight' | 'hotel')[]
): Promise<OverpassPOI[]> {
	const bbox = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`;
	const queries = buildQueries(types, bbox);
	if (queries.length === 0) return [];
	return executeOverpass(queries);
}

/**
 * Search for POIs along a route (within a corridor around the route geometry).
 * Returns POIs sorted by distance from route start.
 */
export async function searchPOIsAlongRoute(
	segments: RouteSegment[],
	types: ('fuel' | 'rest' | 'sight' | 'hotel')[],
	corridorKm: number = 5
): Promise<OverpassPOI[]> {
	if (segments.length === 0 || types.length === 0) return [];

	// Collect all geometry points from all segments
	const allPoints: [number, number][] = [];
	for (const seg of segments) {
		for (const pt of seg.geometry) {
			allPoints.push(pt);
		}
	}

	if (allPoints.length === 0) return [];

	// Build bounding boxes along the route in chunks to avoid huge Overpass queries
	const corridorDeg = corridorKm / 111;
	const chunkSize = 200; // points per chunk
	const bboxes: string[] = [];

	for (let start = 0; start < allPoints.length; start += chunkSize) {
		const chunk = allPoints.slice(start, start + chunkSize);
		let south = Infinity,
			north = -Infinity,
			west = Infinity,
			east = -Infinity;

		for (const [lat, lng] of chunk) {
			if (lat < south) south = lat;
			if (lat > north) north = lat;
			if (lng < west) west = lng;
			if (lng > east) east = lng;
		}

		bboxes.push(`${south - corridorDeg},${west - corridorDeg},${north + corridorDeg},${east + corridorDeg}`);
	}

	// If only one small bbox, use a single query. Otherwise merge into one query with union.
	const allQueries: string[] = [];
	for (const bbox of bboxes) {
		allQueries.push(...buildQueries(types, bbox));
	}

	if (allQueries.length === 0) return [];

	const pois = await executeOverpass(allQueries);

	// Deduplicate POIs by lat/lng (multiple chunks can overlap)
	const seen = new Set<string>();
	const uniquePois = pois.filter((poi) => {
		const key = `${poi.lat.toFixed(6)},${poi.lng.toFixed(6)}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});

	// Filter POIs to only those within the corridor of the route
	const nearRoute = uniquePois.filter((poi) => {
		const dist = minDistanceToRoute(poi.lat, poi.lng, allPoints);
		return dist <= corridorKm;
	});

	// Calculate distance from route start for each POI
	const cumDistances = buildCumulativeDistances(allPoints);
	for (const poi of nearRoute) {
		poi.distanceFromStart = getDistanceAlongRoute(poi.lat, poi.lng, allPoints, cumDistances);
	}

	// Sort by distance from start
	nearRoute.sort((a, b) => (a.distanceFromStart ?? 0) - (b.distanceFromStart ?? 0));

	return nearRoute;
}

// ---------- Internal helpers ----------

function buildQueries(types: string[], bbox: string): string[] {
	const queries: string[] = [];

	if (types.includes('fuel')) {
		queries.push(`node["amenity"="fuel"](${bbox});`);
		queries.push(`way["amenity"="fuel"](${bbox});`);
	}
	if (types.includes('rest')) {
		queries.push(`node["amenity"="restaurant"](${bbox});`);
		queries.push(`node["amenity"="cafe"](${bbox});`);
		queries.push(`node["tourism"="picnic_site"](${bbox});`);
	}
	if (types.includes('sight')) {
		queries.push(`node["tourism"="attraction"](${bbox});`);
		queries.push(`node["tourism"="viewpoint"](${bbox});`);
		queries.push(`node["historic"](${bbox});`);
	}
	if (types.includes('hotel')) {
		queries.push(`node["tourism"="hotel"](${bbox});`);
		queries.push(`node["tourism"="motel"](${bbox});`);
		queries.push(`node["tourism"="guest_house"](${bbox});`);
	}

	return queries;
}

async function executeOverpass(queries: string[]): Promise<OverpassPOI[]> {
	const query = `[out:json][timeout:15];(${queries.join('')});out center;`;

	try {
		const response = await fetch(OVERPASS_API, {
			method: 'POST',
			body: `data=${encodeURIComponent(query)}`,
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			signal: AbortSignal.timeout(20000)
		});

		if (!response.ok) throw new Error(`Overpass API error: ${response.status}`);

		const data = await response.json();

		return data.elements
			.map((el: any) => {
				const lat = el.lat ?? el.center?.lat;
				const lng = el.lon ?? el.center?.lon;
				const tags = el.tags || {};

				let type: OverpassPOI['type'] = 'custom';
				if (tags.amenity === 'fuel') type = 'fuel';
				else if (
					tags.amenity === 'restaurant' ||
					tags.amenity === 'cafe' ||
					tags.tourism === 'picnic_site'
				)
					type = 'rest';
				else if (
					tags.tourism === 'attraction' ||
					tags.tourism === 'viewpoint' ||
					tags.historic
				)
					type = 'sight';
				else if (
					tags.tourism === 'hotel' ||
					tags.tourism === 'motel' ||
					tags.tourism === 'guest_house'
				)
					type = 'hotel';

				return {
					lat,
					lng,
					type,
					name: tags.name || typeLabels[type]
				};
			})
			.filter((p: any) => p.lat && p.lng);
	} catch (err) {
		console.error('Overpass API failed:', err);
		return [];
	}
}

/** Haversine distance in km between two points */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
	const R = 6371;
	const dLat = ((lat2 - lat1) * Math.PI) / 180;
	const dLng = ((lng2 - lng1) * Math.PI) / 180;
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos((lat1 * Math.PI) / 180) *
			Math.cos((lat2 * Math.PI) / 180) *
			Math.sin(dLng / 2) ** 2;
	return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Minimum perpendicular distance from a point to the route polyline in km */
function minDistanceToRoute(
	lat: number,
	lng: number,
	routePoints: [number, number][]
): number {
	let minDist = Infinity;

	// Sample every Nth point for performance (route can have thousands of points)
	const step = Math.max(1, Math.floor(routePoints.length / 500));

	for (let i = 0; i < routePoints.length - 1; i += step) {
		const [lat1, lng1] = routePoints[i];
		const nextIdx = Math.min(i + step, routePoints.length - 1);
		const [lat2, lng2] = routePoints[nextIdx];

		const dist = pointToSegmentDistance(lat, lng, lat1, lng1, lat2, lng2);
		if (dist < minDist) minDist = dist;
	}

	return minDist;
}

/** Distance from point to line segment in km (approximate for small distances) */
function pointToSegmentDistance(
	px: number,
	py: number,
	ax: number,
	ay: number,
	bx: number,
	by: number
): number {
	const dx = bx - ax;
	const dy = by - ay;
	const lenSq = dx * dx + dy * dy;

	if (lenSq === 0) return haversineKm(px, py, ax, ay);

	let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
	t = Math.max(0, Math.min(1, t));

	const closestLat = ax + t * dx;
	const closestLng = ay + t * dy;

	return haversineKm(px, py, closestLat, closestLng);
}

/** Build cumulative distance array along route points */
function buildCumulativeDistances(points: [number, number][]): number[] {
	const cum: number[] = [0];
	for (let i = 1; i < points.length; i++) {
		const d = haversineKm(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
		cum.push(cum[i - 1] + d);
	}
	return cum;
}

/** Get distance along route to the closest point on the route from a POI */
function getDistanceAlongRoute(
	lat: number,
	lng: number,
	routePoints: [number, number][],
	cumDistances: number[]
): number {
	let minDist = Infinity;
	let bestIdx = 0;

	const step = Math.max(1, Math.floor(routePoints.length / 500));

	for (let i = 0; i < routePoints.length; i += step) {
		const d = haversineKm(lat, lng, routePoints[i][0], routePoints[i][1]);
		if (d < minDist) {
			minDist = d;
			bestIdx = i;
		}
	}

	// Refine around bestIdx
	const start = Math.max(0, bestIdx - step);
	const end = Math.min(routePoints.length - 1, bestIdx + step);
	for (let i = start; i <= end; i++) {
		const d = haversineKm(lat, lng, routePoints[i][0], routePoints[i][1]);
		if (d < minDist) {
			minDist = d;
			bestIdx = i;
		}
	}

	return cumDistances[bestIdx];
}

const typeLabels: Record<string, string> = {
	fuel: 'Tankstelle',
	rest: 'Rastplatz',
	sight: 'Sehenswuerdigkeit',
	hotel: 'Unterkunft',
	custom: 'POI'
};

export function getTypeLabel(type: string): string {
	return typeLabels[type] || type;
}

export function getTypeEmoji(type: string): string {
	switch (type) {
		case 'fuel':
			return '\u26FD';
		case 'rest':
			return '\uD83C\uDF7D\uFE0F';
		case 'sight':
			return '\uD83D\uDCF8';
		case 'hotel':
			return '\uD83C\uDFE8';
		default:
			return '\uD83D\uDCCD';
	}
}
