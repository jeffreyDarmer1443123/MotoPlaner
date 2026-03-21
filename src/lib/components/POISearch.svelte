<script lang="ts">
	import {
		searchPOIs,
		searchPOIsAlongRoute,
		getTypeEmoji,
		type OverpassPOI
	} from '$lib/services/pois';
	import { routeStore } from '$lib/stores/route-store.svelte';

	let {
		map,
		onpoischanged
	}: {
		map: any; // L.Map
		onpoischanged?: (pois: OverpassPOI[]) => void;
	} = $props();

	type SearchableType = 'fuel' | 'rest' | 'sight' | 'hotel';

	let activeTypes: Set<SearchableType> = $state(new Set());
	let results: OverpassPOI[] = $state([]);
	let isSearching: boolean = $state(false);
	let searchError: string | null = $state(null);

	// Search generation counter to discard stale results
	let searchGen = 0;

	// Debounce timer for moveend / segment changes
	let moveendTimer: ReturnType<typeof setTimeout> | null = null;

	const typeButtons: { type: SearchableType; emoji: string; label: string }[] = [
		{ type: 'fuel', emoji: '\u26FD', label: 'Tankstellen' },
		{ type: 'rest', emoji: '\uD83C\uDF7D\uFE0F', label: 'Rastplaetze' },
		{ type: 'sight', emoji: '\uD83D\uDCF8', label: 'Sehenswuerdigkeiten' },
		{ type: 'hotel', emoji: '\uD83C\uDFE8', label: 'Unterkuenfte' }
	];

	function toggleType(type: SearchableType) {
		const next = new Set(activeTypes);
		if (next.has(type)) {
			next.delete(type);
		} else {
			next.add(type);
		}
		activeTypes = next;

		if (activeTypes.size === 0) {
			results = [];
			onpoischanged?.([]);
			return;
		}

		// Search immediately on user toggle
		doSearch();
	}

	async function doSearch() {
		if (!map || activeTypes.size === 0) return;

		const myGen = ++searchGen;
		const types = Array.from(activeTypes);
		// Read segments snapshot synchronously before any await
		const segments = [...routeStore.segments];
		const hasRoute = segments.length > 0 && segments.some((s) => s.geometry.length > 0);

		isSearching = true;
		searchError = null;

		try {
			let data: OverpassPOI[];

			if (hasRoute) {
				// Search along the route (5km corridor) — returns POIs with distanceFromStart
				data = await searchPOIsAlongRoute(segments, types, 5);
			} else {
				// No route yet — fall back to map viewport search
				const leafletBounds = map.getBounds();
				const bounds = {
					south: leafletBounds.getSouth(),
					west: leafletBounds.getWest(),
					north: leafletBounds.getNorth(),
					east: leafletBounds.getEast()
				};
				data = await searchPOIs(bounds, types);
			}

			// Discard stale results
			if (myGen !== searchGen) return;

			results = data;
			onpoischanged?.(results);
		} catch (err) {
			if (myGen !== searchGen) return;
			searchError = 'POI-Suche fehlgeschlagen';
			console.error('POI search error:', err);
		} finally {
			if (myGen === searchGen) {
				isSearching = false;
			}
		}
	}

	function addToRoute(poi: OverpassPOI) {
		// Insert at the correct position along the route
		routeStore.insertWaypointAlongRoute(poi.lat, poi.lng, poi.name);
	}

	function formatDistance(km: number): string {
		if (km < 1) return `${Math.round(km * 1000)} m`;
		return `${km.toFixed(1)} km`;
	}

	// Re-search when map moves (only if no route, otherwise route-based search is stable)
	$effect(() => {
		if (!map) return;
		const hasActiveTypes = activeTypes.size > 0;
		const hasRoute = routeStore.segments.length > 0;

		if (!hasActiveTypes || hasRoute) return;

		const handler = () => {
			if (moveendTimer) clearTimeout(moveendTimer);
			moveendTimer = setTimeout(() => doSearch(), 800);
		};

		map.on('moveend', handler);

		return () => {
			if (moveendTimer) {
				clearTimeout(moveendTimer);
				moveendTimer = null;
			}
			map.off('moveend', handler);
		};
	});

	// Re-search when route segments change (if types active)
	let prevSegmentHash = '';
	$effect(() => {
		const segs = routeStore.segments;
		const hasActiveTypes = activeTypes.size > 0;

		// Build a hash from segment count + total geometry points to detect real changes
		const hash = segs.map((s) => s.geometry.length).join(',');

		if (hasActiveTypes && segs.length > 0 && hash !== prevSegmentHash) {
			prevSegmentHash = hash;
			if (moveendTimer) clearTimeout(moveendTimer);
			moveendTimer = setTimeout(() => doSearch(), 1000);
		}
	});
</script>

<div class="poi-search">
	<div class="poi-header">
		<span class="poi-title">POI-Suche</span>
		{#if routeStore.segments.length > 0}
			<span class="poi-hint">entlang der Route</span>
		{/if}
	</div>

	<div class="type-toggles">
		{#each typeButtons as btn}
			<button
				class="type-toggle"
				class:active={activeTypes.has(btn.type)}
				onclick={() => toggleType(btn.type)}
				title={btn.label}
			>
				<span class="toggle-emoji">{btn.emoji}</span>
				<span class="toggle-label">{btn.label}</span>
			</button>
		{/each}
	</div>

	{#if isSearching}
		<div class="poi-status">Suche laeuft...</div>
	{:else if searchError}
		<div class="poi-status poi-error">{searchError}</div>
	{:else if activeTypes.size > 0 && results.length === 0}
		<div class="poi-status">Keine POIs gefunden</div>
	{/if}

	{#if results.length > 0}
		<div class="poi-results">
			<div class="result-count">{results.length} Ergebnisse</div>
			<ul class="poi-list">
				{#each results as poi, i}
					<li class="poi-item">
						<span class="poi-emoji">{getTypeEmoji(poi.type)}</span>
						<div class="poi-info">
							<span class="poi-name">{poi.name}</span>
							{#if poi.distanceFromStart != null}
								<span class="poi-distance">
									ab Start: {formatDistance(poi.distanceFromStart)}
									{#if i > 0 && results[i - 1].distanceFromStart != null}
										<span class="poi-gap">
											(+{formatDistance(poi.distanceFromStart - (results[i - 1].distanceFromStart ?? 0))})
										</span>
									{/if}
								</span>
							{/if}
						</div>
						<button class="poi-add" onclick={() => addToRoute(poi)} title="Zur Route hinzufuegen">
							+
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.poi-search {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem;
		background: var(--bg-card, #16213e);
		border-radius: 8px;
	}

	.poi-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.poi-title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-primary, #eee);
	}

	.poi-hint {
		font-size: 0.7rem;
		color: var(--accent, #4ecca3);
		opacity: 0.8;
	}

	.type-toggles {
		display: flex;
		gap: 0.25rem;
		flex-wrap: wrap;
	}

	.type-toggle {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 4px 8px;
		border-radius: 6px;
		font-size: 0.75rem;
		background: var(--bg-secondary, #1a1a2e);
		color: var(--text-secondary, #a0a0b8);
		border: 1px solid var(--border, #2a2a4a);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.type-toggle:hover {
		border-color: var(--accent, #4ecca3);
	}

	.type-toggle.active {
		background: rgba(78, 204, 163, 0.15);
		border-color: var(--accent, #4ecca3);
		color: var(--accent, #4ecca3);
	}

	.toggle-emoji {
		font-size: 0.85rem;
	}

	.toggle-label {
		display: none;
	}

	@media (min-width: 400px) {
		.toggle-label {
			display: inline;
		}
	}

	.poi-status {
		font-size: 0.8rem;
		color: var(--text-secondary, #a0a0b8);
		text-align: center;
		padding: 0.5rem 0;
	}

	.poi-error {
		color: var(--error, #e94560);
	}

	.poi-results {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.result-count {
		font-size: 0.75rem;
		color: var(--text-secondary, #a0a0b8);
	}

	.poi-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		max-height: 250px;
		overflow-y: auto;
	}

	.poi-item {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.5rem;
		border-radius: 4px;
		background: var(--bg-secondary, #1a1a2e);
		font-size: 0.8rem;
	}

	.poi-emoji {
		flex-shrink: 0;
		font-size: 1rem;
	}

	.poi-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.poi-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text-primary, #eee);
	}

	.poi-distance {
		font-size: 0.7rem;
		color: var(--text-secondary, #a0a0b8);
	}

	.poi-gap {
		color: var(--accent, #4ecca3);
		font-weight: 500;
	}

	.poi-add {
		flex-shrink: 0;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		background: var(--accent, #4ecca3);
		color: var(--bg-primary, #0f0f23);
		font-size: 1rem;
		font-weight: bold;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		border: none;
		padding: 0;
	}

	.poi-add:hover {
		opacity: 0.85;
	}
</style>
