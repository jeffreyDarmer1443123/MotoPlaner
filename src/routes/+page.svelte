<script lang="ts">
	import { goto } from '$app/navigation';
	import { v4 as uuidv4 } from 'uuid';
	import { getRouteList } from '$lib/collaboration/yjs-doc';
	import type { RouteListItem } from '$lib/types';

	let routes: RouteListItem[] = $state([]);
	let isLoading = $state(true);
	let joinLink = $state('');

	async function loadRoutes() {
		isLoading = true;
		try {
			routes = await getRouteList();
		} catch (err) {
			console.error('Failed to load routes:', err);
		} finally {
			isLoading = false;
		}
	}

	function createNewRoute() {
		const id = uuidv4();
		goto(`/edit/${id}`);
	}

	function joinRoute() {
		const trimmed = joinLink.trim();
		if (!trimmed) return;

		// Extract route ID from a link or use as-is
		let routeId = trimmed;
		const match = trimmed.match(/\/edit\/([a-f0-9-]+)/i);
		if (match) {
			routeId = match[1];
		}
		goto(`/edit/${routeId}`);
	}

	function openRoute(id: string) {
		goto(`/edit/${id}`);
	}

	function formatDate(timestamp: number): string {
		if (!timestamp) return 'Unbekannt';
		return new Date(timestamp).toLocaleDateString('de-DE', {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	$effect(() => {
		loadRoutes();
	});
</script>

<svelte:head>
	<title>MotoPlaner</title>
</svelte:head>

<div class="home">
	<header class="home-header">
		<h1 class="app-title">&#x1F3CD;&#xFE0F; MotoPlaner</h1>
		<p class="app-subtitle">Motorrad-Routenplanung mit Echtzeit-Kollaboration</p>
	</header>

	<main class="home-content">
		<section class="actions">
			<button class="btn-primary btn-large" onclick={createNewRoute}>
				+ Neue Route erstellen
			</button>

			<div class="join-section">
				<input
					type="text"
					placeholder="Route-Link oder ID eingeben..."
					bind:value={joinLink}
					onkeydown={(e) => e.key === 'Enter' && joinRoute()}
				/>
				<button class="btn-secondary" onclick={joinRoute}>
					Beitreten
				</button>
			</div>
		</section>

		<section class="route-list">
			<h2>Gespeicherte Routen</h2>

			{#if isLoading}
				<div class="empty-state">Routen werden geladen...</div>
			{:else if routes.length === 0}
				<div class="empty-state">
					<p>Noch keine Routen vorhanden.</p>
					<p>Erstelle eine neue Route, um loszulegen!</p>
				</div>
			{:else}
				<ul class="routes">
					{#each routes as route (route.id)}
						<li>
							<button class="route-card" onclick={() => openRoute(route.id)}>
								<div class="route-info">
									<span class="route-name">{route.name}</span>
									<span class="route-meta">
										{route.waypointCount} Wegpunkte &middot; {formatDate(route.updated)}
									</span>
								</div>
								<span class="route-arrow">&rarr;</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</main>
</div>

<style>
	.home {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-height: 100vh;
		padding: 2rem 1rem;
		overflow-y: auto;
	}

	.home-header {
		text-align: center;
		margin-bottom: 2rem;
	}

	.app-title {
		font-size: 2.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin-bottom: 0.5rem;
	}

	.app-subtitle {
		color: var(--text-secondary);
		font-size: 1rem;
	}

	.home-content {
		width: 100%;
		max-width: 600px;
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		margin-bottom: 2rem;
	}

	.btn-large {
		padding: 14px 24px;
		font-size: 1.1rem;
		font-weight: 600;
		width: 100%;
	}

	.join-section {
		display: flex;
		gap: 0.5rem;
	}

	.join-section input {
		flex: 1;
	}

	.route-list h2 {
		font-size: 1.2rem;
		margin-bottom: 1rem;
		color: var(--text-secondary);
	}

	.routes {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.route-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		padding: 1rem 1.2rem;
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 10px;
		text-align: left;
		color: var(--text-primary);
		transition: border-color 0.2s, background 0.2s;
	}

	.route-card:hover {
		border-color: var(--accent);
		background: var(--bg-secondary);
	}

	.route-info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.route-name {
		font-weight: 600;
		font-size: 1rem;
	}

	.route-meta {
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	.route-arrow {
		font-size: 1.2rem;
		color: var(--accent);
	}

	.empty-state {
		text-align: center;
		color: var(--text-secondary);
		padding: 2rem;
		background: var(--bg-card);
		border-radius: 10px;
		border: 1px dashed var(--border);
	}

	.empty-state p {
		margin-bottom: 0.5rem;
	}
</style>
