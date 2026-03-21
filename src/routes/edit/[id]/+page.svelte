<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import MapEditor from '$lib/components/MapEditor.svelte';
	import ShareDialog from '$lib/components/ShareDialog.svelte';
	import ConnectionStatus from '$lib/components/ConnectionStatus.svelte';
	import ElevationProfile from '$lib/components/ElevationProfile.svelte';
	import Toolbar from '$lib/components/Toolbar.svelte';
	import RouteSettings from '$lib/components/RouteSettings.svelte';
	import POISearch from '$lib/components/POISearch.svelte';
	import L from 'leaflet';
	import { sanitize } from '$lib/services/sanitize';
	import { routeStore } from '$lib/stores/route-store.svelte';
	import { connectToRoom, type CollabProvider, type ConnectionStatus as ConnStatus } from '$lib/collaboration/webrtc-provider';
	import { AwarenessManager } from '$lib/collaboration/awareness';
	import type { PeerPresence } from '$lib/types';
	import type { OverpassPOI } from '$lib/services/pois';

	let isLoading = $state(true);
	let loadError = $state<string | null>(null);
	let isEditingName = $state(false);
	let nameInput = $state('');
	let showShareDialog = $state(false);
	let showSettings = $state(false);
	let showPOISearch = $state(false);
	let editorMap: any = $state(null);
	let poiMarkers: any[] = [];

	let collabProvider = $state<CollabProvider | null>(null);
	let awarenessManager = $state<AwarenessManager | null>(null);
	let connectionStatus = $state<ConnStatus>('disconnected');
	let peersCount = $state(0);
	let peers = $state<Map<number, PeerPresence>>(new Map());

	const routeId = $derived(page.params.id ?? '');

	// Poll connection status and peers from provider/awareness
	let statusInterval: ReturnType<typeof setInterval> | undefined;

	onMount(() => {
		loadRoute();

		// Poll status updates from the provider (getters are not reactive)
		statusInterval = setInterval(() => {
			if (collabProvider) {
				connectionStatus = collabProvider.status;
				peersCount = collabProvider.peersCount;
			}
			if (awarenessManager) {
				peers = new Map(awarenessManager.peers);
			}
		}, 500);

		return () => {
			clearInterval(statusInterval);
			awarenessManager?.destroy();
			collabProvider?.destroy();
			routeStore.destroy();
		};
	});

	async function loadRoute() {
		isLoading = true;
		loadError = null;
		try {
			await routeStore.load(routeId);

			// Connect to WebRTC room for P2P collaboration
			const routeDoc = routeStore.currentDoc;
			if (routeDoc) {
				collabProvider = connectToRoom(routeDoc, routeId);
				awarenessManager = new AwarenessManager(collabProvider.provider.awareness);
				connectionStatus = collabProvider.status;
			}
		} catch (err) {
			loadError = 'Route konnte nicht geladen werden.';
			console.error('Failed to load route:', err);
		} finally {
			isLoading = false;
		}
	}

	function startEditName() {
		nameInput = routeStore.meta.name;
		isEditingName = true;
	}

	function saveName() {
		if (nameInput.trim()) {
			routeStore.updateMeta({ name: nameInput.trim() });
		}
		isEditingName = false;
	}

	function handleNameKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') saveName();
		if (e.key === 'Escape') isEditingName = false;
	}

	function handlePOIsChanged(pois: OverpassPOI[]) {
		// Remove old POI markers
		for (const m of poiMarkers) {
			m.remove();
		}
		poiMarkers = [];

		if (!editorMap) return;

		const typeEmojis: Record<string, string> = {
			fuel: '\u26FD',
			rest: '\uD83C\uDF7D\uFE0F',
			sight: '\uD83D\uDCF8',
			hotel: '\uD83C\uDFE8',
			custom: '\uD83D\uDCCD'
		};

		for (const poi of pois) {
			const emoji = typeEmojis[poi.type] || '\uD83D\uDCCD';
			const icon = L.divIcon({
				className: 'poi-marker',
				html: `<div style="
					font-size: 20px;
					width: 28px;
					height: 28px;
					display: flex;
					align-items: center;
					justify-content: center;
					background: rgba(22, 33, 62, 0.85);
					border: 2px solid #4ecca3;
					border-radius: 50%;
					box-shadow: 0 2px 6px rgba(0,0,0,0.4);
				">${emoji}</div>`,
				iconSize: [28, 28],
				iconAnchor: [14, 14]
			});

			const distLabel =
				poi.distanceFromStart != null
					? ` (${poi.distanceFromStart < 1 ? Math.round(poi.distanceFromStart * 1000) + ' m' : poi.distanceFromStart.toFixed(1) + ' km'})`
					: '';
			const marker = L.marker([poi.lat, poi.lng], { icon })
				.addTo(editorMap)
				.bindTooltip(sanitize(poi.name) + distLabel, { direction: 'top', offset: [0, -16] });

			poiMarkers.push(marker);
		}
	}

	// Clean up POI markers when POI search is closed
	$effect(() => {
		if (!showPOISearch) {
			clearPOIMarkers();
		}
	});

	function clearPOIMarkers() {
		for (const m of poiMarkers) {
			m.remove();
		}
		poiMarkers = [];
	}
</script>

<svelte:head>
	<title>{routeStore.meta.name || 'Route'} - MotoPlaner</title>
</svelte:head>

<div class="editor-page">
	<!-- Top bar -->
	<header class="top-bar">
		<button class="btn-secondary btn-back" onclick={() => goto('/')}>
			&larr;
		</button>

		<div class="route-title">
			{#if isEditingName}
				<input
					class="name-input"
					type="text"
					bind:value={nameInput}
					onkeydown={handleNameKeydown}
					onblur={saveName}
				/>
			{:else}
				<button class="name-display" onclick={startEditName} title="Klicken zum Bearbeiten">
					{routeStore.meta.name || 'Neue Route'}
				</button>
			{/if}
		</div>

		<div class="top-bar-actions">
			{#if collabProvider}
				<ConnectionStatus status={connectionStatus} peersCount={peersCount} />
			{/if}
			<button class="btn-share" onclick={() => (showShareDialog = true)} title="Route teilen">
				Teilen
			</button>
		</div>
	</header>

	<!-- Main content -->
	<div class="editor-content">
		{#if isLoading}
			<div class="loading-screen">
				<p>Route wird geladen...</p>
			</div>
		{:else if loadError}
			<div class="error-screen">
				<p>{loadError}</p>
				<button class="btn-primary" onclick={() => goto('/')}>
					Zurueck zur Startseite
				</button>
			</div>
		{:else}
			<div class="editor-main">
				<MapEditor bind:mapInstance={editorMap} />
				<ElevationProfile segments={routeStore.segments} />
				{#if showPOISearch && editorMap}
					<div class="poi-panel">
						<POISearch map={editorMap} onpoischanged={handlePOIsChanged} />
					</div>
				{/if}
				<Toolbar
					onsettings={() => (showSettings = true)}
					poisActive={showPOISearch}
					ontogglepois={() => (showPOISearch = !showPOISearch)}
				/>
			</div>
		{/if}
	</div>
</div>

<ShareDialog
	roomId={routeId}
	isOpen={showShareDialog}
	onclose={() => (showShareDialog = false)}
/>

<RouteSettings
	isOpen={showSettings}
	onclose={() => (showSettings = false)}
/>

<style>
	.editor-page {
		display: flex;
		flex-direction: column;
		height: 100vh;
		width: 100vw;
	}

	.top-bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 1rem;
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border);
		z-index: 1001;
		min-height: 48px;
	}

	.btn-back {
		padding: 6px 10px;
		font-size: 1.1rem;
	}

	.route-title {
		flex: 1;
		min-width: 0;
	}

	.name-display {
		background: transparent;
		color: var(--text-primary);
		font-size: 1rem;
		font-weight: 600;
		padding: 4px 8px;
		border-radius: 6px;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: left;
		border: none;
		cursor: pointer;
	}

	.name-display:hover {
		background: var(--bg-card);
	}

	.name-input {
		width: 100%;
		font-size: 1rem;
		font-weight: 600;
		padding: 4px 8px;
	}

	.top-bar-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}

	.btn-share {
		padding: 6px 14px;
		background: var(--accent, #e94560);
		color: #fff;
		border: none;
		border-radius: 6px;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
		transition: opacity 0.2s;
	}

	.btn-share:hover {
		opacity: 0.9;
	}

	.editor-content {
		flex: 1;
		min-height: 0;
	}

	.editor-main {
		display: flex;
		flex-direction: column;
		height: 100%;
		position: relative;
	}

	.loading-screen,
	.error-screen {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 100%;
		gap: 1rem;
		color: var(--text-secondary);
	}

	.error-screen p {
		color: var(--error);
		font-size: 1.1rem;
	}

	.poi-panel {
		position: absolute;
		bottom: 80px;
		left: 1rem;
		z-index: 1000;
		width: 280px;
		max-width: calc(100vw - 2rem);
	}
</style>
