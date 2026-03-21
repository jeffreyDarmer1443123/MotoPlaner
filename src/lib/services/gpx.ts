import type { Waypoint, RouteSegment } from '$lib/types';

// Export route as GPX XML string
export function exportGPX(
	name: string,
	waypoints: Waypoint[],
	segments: RouteSegment[]
): string {
	const now = new Date().toISOString();

	let gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="MotoPlaner"
  xmlns="http://www.topografix.com/GPX/1/1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
  <metadata>
    <name>${escapeXml(name)}</name>
    <time>${now}</time>
  </metadata>
`;

	// Waypoints
	for (const wp of waypoints) {
		gpx += `  <wpt lat="${wp.lat}" lon="${wp.lng}">
    <name>${escapeXml(wp.name)}</name>
    <desc>${escapeXml(wp.notes || '')}</desc>
    <type>${wp.type}</type>
  </wpt>\n`;
	}

	// Route track from segments
	if (segments.length > 0) {
		gpx += `  <trk>
    <name>${escapeXml(name)}</name>
    <trkseg>\n`;

		for (const segment of segments) {
			for (const [lat, lng] of segment.geometry) {
				gpx += `      <trkpt lat="${lat}" lon="${lng}"></trkpt>\n`;
			}
		}

		gpx += `    </trkseg>
  </trk>\n`;
	}

	gpx += `</gpx>`;
	return gpx;
}

// Import waypoints from a GPX file
export function importGPX(
	gpxString: string
): { name: string; waypoints: Array<{ lat: number; lng: number; name: string }> } {
	const parser = new DOMParser();
	// Strip namespace to allow simple querySelector calls on namespace-qualified GPX files
	const stripped = gpxString.replace(/\s+xmlns\s*=\s*"[^"]*"/g, '');
	const doc = parser.parseFromString(stripped, 'text/xml');

	// Get route name
	const nameEl = doc.querySelector('metadata > name') || doc.querySelector('trk > name');
	const name = nameEl?.textContent || 'Importierte Route';

	const waypoints: Array<{ lat: number; lng: number; name: string }> = [];

	// Read waypoints
	const wptElements = doc.querySelectorAll('wpt');
	if (wptElements.length > 0) {
		wptElements.forEach((wpt) => {
			const lat = parseFloat(wpt.getAttribute('lat') || '0');
			const lng = parseFloat(wpt.getAttribute('lon') || '0');
			const wpName = wpt.querySelector('name')?.textContent || '';
			if (lat && lng) waypoints.push({ lat, lng, name: wpName });
		});
	}

	// If no waypoints, extract from track points (sample key points)
	if (waypoints.length === 0) {
		const trkpts = doc.querySelectorAll('trkpt');
		if (trkpts.length > 0) {
			// Sample: first, last, and evenly spaced middle points
			const maxWaypoints = 20;
			const step = Math.max(1, Math.floor(trkpts.length / maxWaypoints));

			trkpts.forEach((pt, i) => {
				if (i % step === 0 || i === trkpts.length - 1) {
					const lat = parseFloat(pt.getAttribute('lat') || '0');
					const lng = parseFloat(pt.getAttribute('lon') || '0');
					if (lat && lng)
						waypoints.push({ lat, lng, name: `Punkt ${waypoints.length + 1}` });
				}
			});
		}
	}

	// Also check route points (<rte><rtept>)
	if (waypoints.length === 0) {
		const rtepts = doc.querySelectorAll('rtept');
		rtepts.forEach((pt) => {
			const lat = parseFloat(pt.getAttribute('lat') || '0');
			const lng = parseFloat(pt.getAttribute('lon') || '0');
			const wpName = pt.querySelector('name')?.textContent || '';
			if (lat && lng) waypoints.push({ lat, lng, name: wpName });
		});
	}

	return { name, waypoints };
}

// Download GPX file
export function downloadGPX(
	name: string,
	waypoints: Waypoint[],
	segments: RouteSegment[]
): void {
	const gpx = exportGPX(name, waypoints, segments);
	const blob = new Blob([gpx], { type: 'application/gpx+xml' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `${name.replace(/[^a-zA-Z0-9\u00e4\u00f6\u00fc\u00c4\u00d6\u00dc\u00df-]/g, '_')}.gpx`;
	a.click();
	URL.revokeObjectURL(url);
}

function escapeXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}
