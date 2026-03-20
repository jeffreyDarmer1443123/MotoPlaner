<script lang="ts">
	import { routeStore } from '$lib/stores/route-store.svelte';

	let {
		isOpen,
		onclose
	}: {
		isOpen: boolean;
		onclose: () => void;
	} = $props();

	let name: string = $state('');
	let description: string = $state('');
	let avoidHighways: boolean = $state(false);

	// Sync from store when dialog opens
	$effect(() => {
		if (isOpen) {
			name = routeStore.meta.name;
			description = routeStore.meta.description;
			avoidHighways = routeStore.meta.avoidHighways;
		}
	});

	function handleSave() {
		routeStore.updateMeta({
			name,
			description,
			avoidHighways
		});
		onclose();
	}

	function handleBackdropClick(e: MouseEvent) {
		if ((e.target as HTMLElement).classList.contains('modal-backdrop')) {
			onclose();
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			onclose();
		}
	}
</script>

{#if isOpen}
	<!-- svelte-ignore a11y_no_static_element_interactions a11y_interactive_supports_focus -->
	<div
		class="modal-backdrop"
		onclick={handleBackdropClick}
		onkeydown={handleKeydown}
		role="dialog"
		aria-modal="true"
		aria-label="Routeneinstellungen"
		tabindex="-1"
	>
		<div class="modal-content">
			<div class="modal-header">
				<h3>Routeneinstellungen</h3>
				<button class="modal-close" onclick={onclose} title="Schliessen">&times;</button>
			</div>

			<div class="modal-body">
				<div class="field">
					<label for="route-name">Routenname</label>
					<input
						id="route-name"
						type="text"
						bind:value={name}
						placeholder="Meine Route"
					/>
				</div>

				<div class="field">
					<label for="route-desc">Beschreibung</label>
					<textarea
						id="route-desc"
						bind:value={description}
						placeholder="Optionale Beschreibung der Route..."
						rows="3"
					></textarea>
				</div>

				<div class="field field-toggle">
					<label for="avoid-highways">Autobahnen vermeiden</label>
					<button
						id="avoid-highways"
						class="toggle-switch"
						class:active={avoidHighways}
						onclick={() => (avoidHighways = !avoidHighways)}
						role="switch"
						aria-checked={avoidHighways}
						title="Autobahnen vermeiden"
					>
						<span class="toggle-knob"></span>
					</button>
				</div>
			</div>

			<div class="modal-footer">
				<button class="btn-secondary" onclick={onclose}>Abbrechen</button>
				<button class="btn-primary" onclick={handleSave}>Speichern</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 2000;
	}

	.modal-content {
		background: var(--bg-card, #16213e);
		border: 1px solid var(--border, #2a2a4a);
		border-radius: 12px;
		width: 90%;
		max-width: 420px;
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border, #2a2a4a);
	}

	.modal-header h3 {
		font-size: 1rem;
		color: var(--text-primary, #eee);
		margin: 0;
	}

	.modal-close {
		background: transparent;
		color: var(--text-secondary, #a0a0b8);
		font-size: 1.4rem;
		padding: 2px 6px;
		border-radius: 4px;
		border: none;
		cursor: pointer;
	}

	.modal-close:hover {
		color: var(--text-primary, #eee);
	}

	.modal-body {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.field label {
		font-size: 0.8rem;
		color: var(--text-secondary, #a0a0b8);
		font-weight: 500;
	}

	.field input,
	.field textarea {
		background: var(--bg-secondary, #1a1a2e);
		border: 1px solid var(--border, #2a2a4a);
		border-radius: 6px;
		padding: 0.5rem 0.75rem;
		color: var(--text-primary, #eee);
		font-size: 0.85rem;
		font-family: inherit;
		resize: vertical;
	}

	.field input:focus,
	.field textarea:focus {
		outline: none;
		border-color: var(--accent, #4ecca3);
	}

	.field-toggle {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
	}

	.toggle-switch {
		position: relative;
		width: 44px;
		height: 24px;
		border-radius: 12px;
		background: var(--bg-secondary, #1a1a2e);
		border: 1px solid var(--border, #2a2a4a);
		cursor: pointer;
		padding: 0;
		transition: background 0.2s ease;
	}

	.toggle-switch.active {
		background: var(--accent, #4ecca3);
		border-color: var(--accent, #4ecca3);
	}

	.toggle-knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: white;
		transition: transform 0.2s ease;
	}

	.toggle-switch.active .toggle-knob {
		transform: translateX(20px);
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 1rem 1.25rem;
		border-top: 1px solid var(--border, #2a2a4a);
	}

	.btn-secondary {
		background: var(--bg-secondary, #1a1a2e);
		color: var(--text-secondary, #a0a0b8);
		border: 1px solid var(--border, #2a2a4a);
		padding: 0.5rem 1rem;
		border-radius: 6px;
		font-size: 0.85rem;
		cursor: pointer;
	}

	.btn-secondary:hover {
		color: var(--text-primary, #eee);
	}

	.btn-primary {
		background: var(--accent, #4ecca3);
		color: var(--bg-primary, #0f0f23);
		border: none;
		padding: 0.5rem 1rem;
		border-radius: 6px;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
	}

	.btn-primary:hover {
		opacity: 0.9;
	}
</style>
