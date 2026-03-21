<script lang="ts">
	import type { ConnectionStatus } from '$lib/collaboration/webrtc-provider';

	let { status, peersCount }: {
		status: ConnectionStatus;
		peersCount: number;
	} = $props();

	const statusLabel = $derived(
		status === 'connected'
			? peersCount > 0
				? `${peersCount} verbunden`
				: 'Verbunden'
			: status === 'connecting'
				? 'Verbinde...'
				: status === 'error'
					? 'Fehler'
					: 'Getrennt'
	);
</script>

<div class="connection-status" title={statusLabel}>
	<span class="status-dot {status}"></span>
	<span class="status-text">{statusLabel}</span>
</div>

<style>
	.connection-status {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		background: var(--bg-card, #1a1a2e);
		border: 1px solid var(--border, #2a2a4a);
		border-radius: 20px;
		font-size: 0.75rem;
		color: var(--text-secondary, #a0a0b0);
		white-space: nowrap;
	}

	.status-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.status-dot.connected {
		background: #4ecca3;
		box-shadow: 0 0 4px #4ecca3;
	}

	.status-dot.connecting {
		background: #ffc107;
		box-shadow: 0 0 4px #ffc107;
		animation: pulse 1.5s ease-in-out infinite;
	}

	.status-dot.error {
		background: #e94560;
		box-shadow: 0 0 4px #e94560;
	}

	.status-dot.disconnected {
		background: #666;
	}

	.status-text {
		color: var(--text-secondary, #a0a0b0);
	}

	@keyframes pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.4; }
	}
</style>
