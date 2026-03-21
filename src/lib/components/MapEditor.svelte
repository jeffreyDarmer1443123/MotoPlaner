<script lang="ts">
	import { onMount } from 'svelte';
	import L from 'leaflet';
	import Map from './Map.svelte';
	import { routeStore } from '$lib/stores/route-store.svelte';
	import { sanitize } from '$lib/services/sanitize';
	import type { Waypoint } from '$lib/types';

	let { mapInstance = $bindable(null) }: { mapInstance?: L.Map | null } = $props();

	let map: L.Map | null = $state(null);

	// Expose map to parent
	$effect(() => {
		mapInstance = map;
	});
	let markers: Record<string, L.Marker> = {};
	let routePolylines: L.Polyline[] = [];

	const MARKER_COLORS: Record<string, string> = {
		start: '#4ecca3',
		end: '#e94560',
		via: '#ffc107',
		stop: '#ff6b81'
	};

	function createIcon(type: string): L.DivIcon {
		const color = MARKER_COLORS[type] || MARKER_COLORS.via;
		const label = type === 'start' ? 'S' : type === 'end' ? 'E' : type === 'stop' ? 'P' : '';
		return L.divIcon({
			className: 'custom-marker',
			html: `<div style="
				width: 28px;
				height: 28px;
				border-radius: 50%;
				background: ${color};
				border: 3px solid white;
				box-shadow: 0 2px 6px rgba(0,0,0,0.4);
				display: flex;
				align-items: center;
				justify-content: center;
				font-size: 12px;
				font-weight: bold;
				color: #1a1a2e;
			">${label}</div>`,
			iconSize: [28, 28],
			iconAnchor: [14, 14]
		});
	}

	function clearMarkers() {
		for (const marker of Object.values(markers)) {
			marker.remove();
		}
		markers = {};
	}

	function clearPolylines() {
		for (const line of routePolylines) {
			line.remove();
		}
		routePolylines = [];
	}

	function updateMarkers(waypoints: Waypoint[]) {
		if (!map) return;

		// Remove markers that no longer exist
		const currentIds = new Set(waypoints.map((wp) => wp.id));
		for (const id of Object.keys(markers)) {
			if (!currentIds.has(id)) {
				markers[id].remove();
				delete markers[id];
			}
		}

		// Add or update markers
		for (const wp of waypoints) {
			if (markers[wp.id]) {
				// Update position and icon
				markers[wp.id].setLatLng([wp.lat, wp.lng]);
				markers[wp.id].setIcon(createIcon(wp.type));
			} else {
				// Create new marker
				const marker = L.marker([wp.lat, wp.lng], {
					icon: createIcon(wp.type),
					draggable: true
				}).addTo(map);

				// Drag handler
				marker.on('dragend', () => {
					const pos = marker.getLatLng();
					routeStore.moveWaypoint(wp.id, pos.lat, pos.lng);
				});

				// Right-click to remove
				marker.on('contextmenu', (e: L.LeafletEvent) => {
					L.DomEvent.preventDefault(e as any);
					routeStore.removeWaypoint(wp.id);
				});

				// Tooltip with name
				marker.bindTooltip(sanitize(wp.name), {
					direction: 'top',
					offset: [0, -16]
				});

				markers[wp.id] = marker;
			}
		}
	}

	function updatePolylines() {
		if (!map) return;
		clearPolylines();

		for (const segment of routeStore.segments) {
			if (segment.geometry.length > 0) {
				const polyline = L.polyline(segment.geometry, {
					color: '#e94560',
					weight: 4,
					opacity: 0.8
				}).addTo(map);
				routePolylines.push(polyline);
			}
		}
	}

	function handleMapClick(e: L.LeafletMouseEvent) {
		routeStore.addWaypoint(e.latlng.lat, e.latlng.lng);
	}

	$effect(() => {
		if (map) {
			map.on('click', handleMapClick);
			return () => {
				map?.off('click', handleMapClick);
			};
		}
	});

	// React to waypoint changes
	$effect(() => {
		const wps = routeStore.waypoints;
		updateMarkers(wps);
	});

	// React to segment changes
	$effect(() => {
		const segs = routeStore.segments;
		if (segs) {
			updatePolylines();
		}
	});

	function formatDistance(km: number): string {
		if (km < 1) return `${Math.round(km * 1000)} m`;
		return `${km.toFixed(1)} km`;
	}

	function formatDuration(minutes: number): string {
		const h = Math.floor(minutes / 60);
		const m = Math.round(minutes % 60);
		if (h === 0) return `${m} min`;
		return `${h} h ${m} min`;
	}
</script>

<div class="editor-layout">
	<!-- Sidebar (desktop only) -->
	<aside class="sidebar">
		<div class="sidebar-header">
			<h3>Wegpunkte</h3>
			<div class="sidebar-actions">
				<button class="btn-secondary btn-sm" onclick={() => routeStore.undo()} title="Undo">
					&#x21A9;
				</button>
				<button class="btn-secondary btn-sm" onclick={() => routeStore.redo()} title="Redo">
					&#x21AA;
				</button>
			</div>
		</div>

		{#if routeStore.waypoints.length === 0}
			<p class="hint">Klicke auf die Karte, um Wegpunkte hinzuzufuegen.</p>
		{:else}
			<ul class="waypoint-list">
				{#each routeStore.waypoints as wp, i (wp.id)}
					<li class="waypoint-item">
						<span
							class="wp-dot"
							style="background: {MARKER_COLORS[wp.type] || MARKER_COLORS.via}"
						></span>
						<span class="wp-name">{wp.name}</span>
						<button
							class="wp-remove"
							onclick={() => routeStore.removeWaypoint(wp.id)}
							title="Entfernen"
						>
							&times;
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		{#if routeStore.segments.length > 0}
			<div class="route-summary">
				<div class="summary-item">
					<span class="summary-label">Distanz</span>
					<span class="summary-value">{formatDistance(routeStore.totalDistance)}</span>
				</div>
				<div class="summary-item">
					<span class="summary-label">Dauer</span>
					<span class="summary-value">{formatDuration(routeStore.totalDuration)}</span>
				</div>
			</div>
		{/if}
	</aside>

	<!-- Map area -->
	<div class="map-area">
		{#if routeStore.isCalculating}
			<div class="calculating-indicator">Berechne Route...</div>
		{/if}

		{#if routeStore.routeError}
			<div class="error-indicator">{routeStore.routeError}</div>
		{/if}

		<Map bind:map center={{ lat: 50.1109, lng: 8.6821 }} zoom={6} />
	</div>
</div>

<style>
	.editor-layout {
		display: flex;
		width: 100%;
		height: 100%;
	}

	.sidebar {
		width: 280px;
		min-width: 280px;
		background: var(--bg-secondary);
		border-right: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		padding: 1rem;
	}

	.sidebar-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 1rem;
	}

	.sidebar-header h3 {
		font-size: 1rem;
		color: var(--text-primary);
	}

	.sidebar-actions {
		display: flex;
		gap: 0.25rem;
	}

	.btn-sm {
		padding: 4px 8px;
		font-size: 0.8rem;
	}

	.hint {
		color: var(--text-secondary);
		font-size: 0.85rem;
		line-height: 1.4;
	}

	.waypoint-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.waypoint-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem;
		border-radius: 6px;
		background: var(--bg-card);
		font-size: 0.85rem;
	}

	.wp-dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.wp-name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.wp-remove {
		background: transparent;
		color: var(--text-secondary);
		padding: 2px 6px;
		font-size: 1rem;
		border-radius: 4px;
	}

	.wp-remove:hover {
		color: var(--error);
		background: rgba(233, 69, 96, 0.1);
	}

	.route-summary {
		margin-top: auto;
		padding-top: 1rem;
		border-top: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.summary-item {
		display: flex;
		justify-content: space-between;
		font-size: 0.85rem;
	}

	.summary-label {
		color: var(--text-secondary);
	}

	.summary-value {
		color: var(--text-primary);
		font-weight: 600;
	}

	.map-area {
		flex: 1;
		position: relative;
		min-width: 0;
	}

	.calculating-indicator {
		position: absolute;
		top: 1rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 1000;
		background: var(--bg-card);
		color: var(--warning);
		padding: 8px 16px;
		border-radius: 8px;
		font-size: 0.85rem;
		border: 1px solid var(--warning);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
	}

	.error-indicator {
		position: absolute;
		top: 1rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 1000;
		background: var(--bg-card);
		color: var(--error);
		padding: 8px 16px;
		border-radius: 8px;
		font-size: 0.85rem;
		border: 1px solid var(--error);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
	}

	@media (max-width: 768px) {
		.sidebar {
			display: none;
		}
	}
</style>
