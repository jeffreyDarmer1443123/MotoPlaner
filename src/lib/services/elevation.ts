const ELEVATION_API = 'https://api.open-elevation.com/api/v1/lookup';

export interface ElevationPoint {
	lat: number;
	lng: number;
	elevation: number;
	distance: number; // cumulative distance from start in km
}

// Sample points along route geometry, query elevation, return profile
export async function getElevationProfile(
	geometry: [number, number][] // [lat, lng] pairs
): Promise<ElevationPoint[]> {
	// Sample every Nth point to avoid huge requests (max ~100 points)
	const maxPoints = 100;
	const step = Math.max(1, Math.floor(geometry.length / maxPoints));
	const sampled = geometry.filter((_, i) => i % step === 0 || i === geometry.length - 1);

	// Build locations payload
	const locations = sampled.map(([lat, lng]) => ({ latitude: lat, longitude: lng }));

	try {
		const response = await fetch(ELEVATION_API, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ locations }),
			signal: AbortSignal.timeout(15000)
		});

		if (!response.ok) throw new Error(`Elevation API error: ${response.status}`);

		const data = await response.json();

		// Calculate cumulative distances
		let cumulativeDistance = 0;
		return data.results.map((result: any, i: number) => {
			if (i > 0) {
				cumulativeDistance += haversineDistance(
					sampled[i - 1][0],
					sampled[i - 1][1],
					sampled[i][0],
					sampled[i][1]
				);
			}
			return {
				lat: result.latitude,
				lng: result.longitude,
				elevation: result.elevation,
				distance: cumulativeDistance
			};
		});
	} catch (err) {
		console.error('Elevation API failed:', err);
		return []; // graceful degradation
	}
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const R = 6371;
	const dLat = ((lat2 - lat1) * Math.PI) / 180;
	const dLon = ((lon2 - lon1) * Math.PI) / 180;
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos((lat1 * Math.PI) / 180) *
			Math.cos((lat2 * Math.PI) / 180) *
			Math.sin(dLon / 2) ** 2;
	return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
