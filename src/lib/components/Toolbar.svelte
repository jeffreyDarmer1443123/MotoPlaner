<script lang="ts">
	import { routeStore } from '$lib/stores/route-store.svelte';
	import { downloadGPX, importGPX } from '$lib/services/gpx';

	let {
		ontogglepois,
		onsettings,
		poisActive = false
	}: {
		ontogglepois?: () => void;
		onsettings?: () => void;
		poisActive?: boolean;
	} = $props();

	let fileInput: HTMLInputElement | null = $state(null);
	let isImporting: boolean = $state(false);

	function handleExport() {
		if (routeStore.waypoints.length === 0) return;
		downloadGPX(routeStore.meta.name || 'MotoPlaner-Route', routeStore.waypoints, routeStore.segments);
	}

	function handleImportClick() {
		fileInput?.click();
	}

	async function handleFileSelected(e: Event) {
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		isImporting = true;

		try {
			const text = await file.text();
			const result = importGPX(text);

			// Update route name
			if (result.name) {
				routeStore.updateMeta({ name: result.name });
			}

			// Add imported waypoints
			for (const wp of result.waypoints) {
				routeStore.addWaypoint(wp.lat, wp.lng);
			}
		} catch (err) {
			console.error('GPX import failed:', err);
		} finally {
			isImporting = false;
			// Reset file input so the same file can be imported again
			if (input) input.value = '';
		}
	}

	function handleUndo() {
		routeStore.undo();
	}

	function handleRedo() {
		routeStore.redo();
	}
</script>

<div class="toolbar">
	<div class="toolbar-group">
		<button
			class="toolbar-btn"
			onclick={handleUndo}
			title="Rueckgaengig (Undo)"
		>
			<span class="toolbar-icon">&#x21A9;</span>
			<span class="toolbar-label">Undo</span>
		</button>
		<button
			class="toolbar-btn"
			onclick={handleRedo}
			title="Wiederholen (Redo)"
		>
			<span class="toolbar-icon">&#x21AA;</span>
			<span class="toolbar-label">Redo</span>
		</button>
	</div>

	<div class="toolbar-divider"></div>

	<div class="toolbar-group">
		<button
			class="toolbar-btn"
			onclick={handleExport}
			disabled={routeStore.waypoints.length === 0}
			title="Route als GPX exportieren"
		>
			<span class="toolbar-icon">&#x2B07;</span>
			<span class="toolbar-label">GPX Export</span>
		</button>
		<button
			class="toolbar-btn"
			onclick={handleImportClick}
			disabled={isImporting}
			title="GPX-Datei importieren"
		>
			<span class="toolbar-icon">&#x2B06;</span>
			<span class="toolbar-label">{isImporting ? 'Importiere...' : 'GPX Import'}</span>
		</button>
		<input
			type="file"
			accept=".gpx,application/gpx+xml"
			bind:this={fileInput}
			onchange={handleFileSelected}
			class="hidden-input"
		/>
	</div>

	<div class="toolbar-divider"></div>

	<div class="toolbar-group">
		<button
			class="toolbar-btn"
			class:active={poisActive}
			onclick={() => ontogglepois?.()}
			title="POI-Suche ein-/ausblenden"
		>
			<span class="toolbar-icon">&#x1F50D;</span>
			<span class="toolbar-label">POIs</span>
		</button>
		<button
			class="toolbar-btn"
			onclick={() => onsettings?.()}
			title="Routeneinstellungen"
		>
			<span class="toolbar-icon">&#x2699;</span>
			<span class="toolbar-label">Einstellungen</span>
		</button>
	</div>
</div>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.4rem 0.75rem;
		background: var(--bg-card, #16213e);
		border-top: 1px solid var(--border, #2a2a4a);
		overflow-x: auto;
		flex-shrink: 0;
	}

	.toolbar-group {
		display: flex;
		gap: 0.15rem;
	}

	.toolbar-divider {
		width: 1px;
		height: 24px;
		background: var(--border, #2a2a4a);
		margin: 0 0.25rem;
		flex-shrink: 0;
	}

	.toolbar-btn {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		padding: 6px 10px;
		border-radius: 6px;
		font-size: 0.8rem;
		background: transparent;
		color: var(--text-secondary, #a0a0b8);
		border: 1px solid transparent;
		cursor: pointer;
		white-space: nowrap;
		transition: all 0.15s ease;
	}

	.toolbar-btn:hover:not(:disabled) {
		background: var(--bg-secondary, #1a1a2e);
		color: var(--text-primary, #eee);
		border-color: var(--border, #2a2a4a);
	}

	.toolbar-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.toolbar-btn.active {
		background: rgba(78, 204, 163, 0.15);
		color: var(--accent, #4ecca3);
		border-color: var(--accent, #4ecca3);
	}

	.toolbar-icon {
		font-size: 1rem;
		line-height: 1;
	}

	.toolbar-label {
		display: none;
	}

	@media (min-width: 600px) {
		.toolbar-label {
			display: inline;
		}
	}

	.hidden-input {
		display: none;
	}
</style>
