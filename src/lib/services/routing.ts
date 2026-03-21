import type { RouteSegment } from '$lib/types';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving/';
const VALHALLA_BASE = 'https://valhalla1.openstreetmap.de/route';

export class RateLimitError extends Error {
	constructor() {
		super('Rate limit exceeded. Please wait a moment and try again.');
		this.name = 'RateLimitError';
	}
}

export async function calculateRoute(
	waypoints: { lat: number; lng: number }[],
	options?: { avoidHighways?: boolean }
): Promise<RouteSegment[]> {
	if (waypoints.length < 2) {
		return [];
	}

	if (options?.avoidHighways) {
		return calculateRouteValhalla(waypoints);
	}

	return calculateRouteOSRM(waypoints);
}

// ---------- OSRM (default, fast) ----------

async function calculateRouteOSRM(
	waypoints: { lat: number; lng: number }[]
): Promise<RouteSegment[]> {
	const coords = waypoints.map((wp) => `${wp.lng},${wp.lat}`).join(';');
	const url = `${OSRM_BASE}${coords}?overview=full&geometries=geojson&steps=true`;

	let response: Response;
	try {
		response = await fetch(url);
	} catch {
		console.error('OSRM fetch failed: network error');
		return [];
	}

	if (response.status === 429) {
		throw new RateLimitError();
	}

	if (!response.ok) {
		console.error(`OSRM returned status ${response.status}`);
		return [];
	}

	let data: any;
	try {
		data = await response.json();
	} catch {
		console.error('OSRM response is not valid JSON');
		return [];
	}

	if (data.code !== 'Ok' || !data.routes?.[0]?.legs) {
		console.error('OSRM response error:', data.code);
		return [];
	}

	const route = data.routes[0];
	const segments: RouteSegment[] = [];

	for (let i = 0; i < route.legs.length; i++) {
		const leg = route.legs[i];
		// Build leg geometry from step geometries (accurate per-leg splitting)
		const legCoords: [number, number][] = [];
		if (leg.steps) {
			for (const step of leg.steps) {
				if (step.geometry?.coordinates) {
					for (let j = 0; j < step.geometry.coordinates.length; j++) {
						// Skip first point of subsequent steps to avoid duplicates
						if (legCoords.length > 0 && j === 0) continue;
						legCoords.push(step.geometry.coordinates[j]);
					}
				}
			}
		}

		segments.push({
			fromWaypointId: '',
			toWaypointId: '',
			geometry: legCoords.map(
				(coord: [number, number]) => [coord[1], coord[0]] as [number, number]
			),
			distance: leg.distance / 1000,
			duration: leg.duration / 60
		});
	}

	return segments;
}

// ---------- Valhalla (avoid highways) ----------

async function calculateRouteValhalla(
	waypoints: { lat: number; lng: number }[]
): Promise<RouteSegment[]> {
	const locations = waypoints.map((wp) => ({
		lat: wp.lat,
		lon: wp.lng,
		type: 'break' as const
	}));

	const body = {
		locations,
		costing: 'auto',
		costing_options: {
			auto: {
				use_highways: 0,
				use_tolls: 0.2
			}
		},
		units: 'km',
		directions_options: {
			units: 'km'
		}
	};

	let response: Response;
	try {
		response = await fetch(VALHALLA_BASE, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body)
		});
	} catch {
		console.error('Valhalla fetch failed: network error');
		return [];
	}

	if (response.status === 429) {
		throw new RateLimitError();
	}

	if (!response.ok) {
		console.error(`Valhalla returned status ${response.status}`);
		return [];
	}

	let data: any;
	try {
		data = await response.json();
	} catch {
		console.error('Valhalla response is not valid JSON');
		return [];
	}

	if (!data.trip?.legs) {
		console.error('Valhalla response error:', data.status_message || 'unknown');
		return [];
	}

	const segments: RouteSegment[] = [];

	for (const leg of data.trip.legs) {
		// Valhalla returns shape as encoded polyline6
		const geometry = decodePolyline6(leg.shape);

		segments.push({
			fromWaypointId: '',
			toWaypointId: '',
			geometry,
			distance: leg.summary.length, // already in km
			duration: leg.summary.time / 60 // seconds to minutes
		});
	}

	return segments;
}

// Decode Valhalla's encoded polyline (precision 6)
function decodePolyline6(encoded: string): [number, number][] {
	const coords: [number, number][] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;

	while (index < encoded.length) {
		let shift = 0;
		let result = 0;
		let byte: number;

		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);

		const dlat = result & 1 ? ~(result >> 1) : result >> 1;
		lat += dlat;

		shift = 0;
		result = 0;

		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);

		const dlng = result & 1 ? ~(result >> 1) : result >> 1;
		lng += dlng;

		coords.push([lat / 1e6, lng / 1e6]);
	}

	return coords;
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingReject: ((reason?: any) => void) | null = null;

export class DebounceCancelledError extends Error {
	constructor() {
		super('Debounce cancelled');
		this.name = 'DebounceCancelledError';
	}
}

export function debouncedCalculateRoute(
	waypoints: { lat: number; lng: number }[],
	options?: { avoidHighways?: boolean }
): Promise<RouteSegment[]> {
	// Reject the previous pending promise so it doesn't hang
	if (pendingReject) {
		pendingReject(new DebounceCancelledError());
		pendingReject = null;
	}
	if (debounceTimer) {
		clearTimeout(debounceTimer);
	}

	return new Promise((resolve, reject) => {
		pendingReject = reject;
		debounceTimer = setTimeout(async () => {
			pendingReject = null;
			try {
				const result = await calculateRoute(waypoints, options);
				resolve(result);
			} catch (err) {
				reject(err);
			}
		}, 300);
	});
}
