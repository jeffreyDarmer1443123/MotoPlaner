<script lang="ts">
	import { generateShareUrl } from '$lib/collaboration/webrtc-provider';

	let { roomId, isOpen, onclose }: {
		roomId: string;
		isOpen: boolean;
		onclose: () => void;
	} = $props();

	let copied = $state(false);

	const shareUrl = $derived(generateShareUrl(roomId));
	const qrCodeUrl = $derived(
		`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(shareUrl)}&bgcolor=1a1a2e&color=e8e8e8`
	);

	async function copyUrl() {
		try {
			await navigator.clipboard.writeText(shareUrl);
			copied = true;
			setTimeout(() => { copied = false; }, 2000);
		} catch {
			// Fallback for older browsers
			const input = document.createElement('input');
			input.value = shareUrl;
			document.body.appendChild(input);
			input.select();
			document.execCommand('copy');
			document.body.removeChild(input);
			copied = true;
			setTimeout(() => { copied = false; }, 2000);
		}
	}

	function handleBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) {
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
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_interactive_supports_focus -->
	<div class="dialog-backdrop" onclick={handleBackdropClick} onkeydown={handleKeydown} role="dialog" aria-modal="true" aria-label="Route teilen" tabindex="-1">
		<div class="dialog-content">
			<div class="dialog-header">
				<h2>Route teilen</h2>
				<button class="dialog-close" onclick={onclose} aria-label="Schliessen">&times;</button>
			</div>

			<div class="dialog-body">
				<p class="dialog-description">
					Teile diesen Link, damit andere die Route gemeinsam bearbeiten koennen.
				</p>

				<div class="qr-container">
					<img src={qrCodeUrl} alt="QR Code zum Teilen" width="200" height="200" />
				</div>

				<div class="url-container">
					<input
						class="url-input"
						type="text"
						readonly
						value={shareUrl}
						onclick={(e) => (e.target as HTMLInputElement).select()}
					/>
					<button class="btn-copy" onclick={copyUrl}>
						{copied ? 'Kopiert!' : 'Kopieren'}
					</button>
				</div>

				<p class="dialog-hint">
					Alle mit diesem Link koennen die Route in Echtzeit mitbearbeiten.
				</p>
			</div>
		</div>
	</div>
{/if}

<style>
	.dialog-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 2000;
		padding: 1rem;
	}

	.dialog-content {
		background: var(--bg-secondary, #16213e);
		border: 1px solid var(--border, #2a2a4a);
		border-radius: 12px;
		width: 100%;
		max-width: 420px;
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
	}

	.dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border, #2a2a4a);
	}

	.dialog-header h2 {
		font-size: 1.1rem;
		font-weight: 600;
		color: var(--text-primary, #e8e8e8);
		margin: 0;
	}

	.dialog-close {
		background: transparent;
		color: var(--text-secondary, #a0a0b0);
		font-size: 1.5rem;
		padding: 4px 8px;
		border-radius: 6px;
		line-height: 1;
		border: none;
		cursor: pointer;
	}

	.dialog-close:hover {
		color: var(--text-primary, #e8e8e8);
		background: var(--bg-card, #1a1a2e);
	}

	.dialog-body {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}

	.dialog-description {
		color: var(--text-secondary, #a0a0b0);
		font-size: 0.9rem;
		text-align: center;
		line-height: 1.4;
		margin: 0;
	}

	.qr-container {
		background: #fff;
		padding: 12px;
		border-radius: 8px;
	}

	.qr-container img {
		display: block;
	}

	.url-container {
		display: flex;
		width: 100%;
		gap: 0.5rem;
	}

	.url-input {
		flex: 1;
		padding: 0.5rem 0.75rem;
		background: var(--bg-card, #1a1a2e);
		border: 1px solid var(--border, #2a2a4a);
		border-radius: 6px;
		color: var(--text-primary, #e8e8e8);
		font-size: 0.85rem;
		min-width: 0;
	}

	.url-input:focus {
		outline: none;
		border-color: var(--accent, #e94560);
	}

	.btn-copy {
		padding: 0.5rem 1rem;
		background: var(--accent, #e94560);
		color: #fff;
		border: none;
		border-radius: 6px;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
		min-width: 90px;
		transition: background 0.2s;
	}

	.btn-copy:hover {
		opacity: 0.9;
	}

	.dialog-hint {
		color: var(--text-secondary, #a0a0b0);
		font-size: 0.8rem;
		text-align: center;
		margin: 0;
		opacity: 0.7;
	}
</style>
