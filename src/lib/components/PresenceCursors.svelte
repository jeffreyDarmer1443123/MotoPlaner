<script lang="ts">
	import L from 'leaflet';
	import type { PeerPresence } from '$lib/types';

	let { map, peers }: {
		map: L.Map;
		peers: Map<number, PeerPresence>;
	} = $props();

	let cursorMarkers: Map<number, L.Marker> = new Map();

	function createCursorIcon(peer: PeerPresence): L.DivIcon {
		return L.divIcon({
			className: 'peer-cursor',
			html: `<div style="
				position: relative;
				pointer-events: none;
			">
				<svg width="24" height="24" viewBox="0 0 24 24" style="filter: drop-shadow(0 1px 3px rgba(0,0,0,0.4));">
					<path d="M5 3l14 8-6 2-3 7z" fill="${peer.color}" stroke="#fff" stroke-width="1.5"/>
				</svg>
				<div style="
					position: absolute;
					top: 22px;
					left: 12px;
					background: ${peer.color};
					color: #fff;
					padding: 2px 6px;
					border-radius: 4px;
					font-size: 11px;
					font-weight: 600;
					white-space: nowrap;
					box-shadow: 0 1px 4px rgba(0,0,0,0.3);
				">${peer.name}</div>
			</div>`,
			iconSize: [24, 24],
			iconAnchor: [5, 3]
		});
	}

	$effect(() => {
		if (!map) return;

		// Track which peers are still present
		const currentPeerIds = new Set(peers.keys());

		// Remove markers for peers that disconnected
		for (const [clientId, marker] of cursorMarkers) {
			if (!currentPeerIds.has(clientId)) {
				marker.remove();
				cursorMarkers.delete(clientId);
			}
		}

		// Add or update markers for current peers
		for (const [clientId, peer] of peers) {
			if (!peer.cursor) {
				// Peer has no cursor position, remove marker if exists
				const existing = cursorMarkers.get(clientId);
				if (existing) {
					existing.remove();
					cursorMarkers.delete(clientId);
				}
				continue;
			}

			const existing = cursorMarkers.get(clientId);
			if (existing) {
				// Update position and icon
				existing.setLatLng([peer.cursor.lat, peer.cursor.lng]);
				existing.setIcon(createCursorIcon(peer));
			} else {
				// Create new marker
				const marker = L.marker([peer.cursor.lat, peer.cursor.lng], {
					icon: createCursorIcon(peer),
					interactive: false,
					zIndexOffset: 1000
				}).addTo(map);
				cursorMarkers.set(clientId, marker);
			}
		}

		return () => {
			// Cleanup all markers when effect is destroyed
			for (const marker of cursorMarkers.values()) {
				marker.remove();
			}
			cursorMarkers.clear();
		};
	});
</script>
