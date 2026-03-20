<script lang="ts">
	import { onMount } from 'svelte';
	import L from 'leaflet';

	let {
		center = { lat: 50.1109, lng: 8.6821 },
		zoom = 6,
		map = $bindable<L.Map | null>(null)
	}: {
		center?: { lat: number; lng: number };
		zoom?: number;
		map?: L.Map | null;
	} = $props();

	let mapContainer: HTMLDivElement;

	onMount(() => {
		map = L.map(mapContainer, {
			center: [center.lat, center.lng],
			zoom,
			zoomControl: true
		});

		L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
			attribution:
				'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
			maxZoom: 19
		}).addTo(map);

		// Fix tile loading issue on init
		setTimeout(() => {
			map?.invalidateSize();
		}, 100);

		return () => {
			if (map) {
				map.remove();
				map = null;
			}
		};
	});
</script>

<svelte:head>
	<link
		rel="stylesheet"
		href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
		integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
		crossorigin=""
	/>
</svelte:head>

<div class="map-wrapper" bind:this={mapContainer}></div>

<style>
	.map-wrapper {
		width: 100%;
		height: 100%;
		min-height: 300px;
	}
</style>
