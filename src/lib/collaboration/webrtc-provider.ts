import { WebrtcProvider } from 'y-webrtc';
import type { RouteDoc } from './yjs-doc';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface CollabProvider {
	provider: WebrtcProvider;
	status: ConnectionStatus;
	peersCount: number;
	roomId: string;
	destroy: () => void;
}

// Connect a Yjs document to a WebRTC room for P2P sync
export function connectToRoom(routeDoc: RouteDoc, roomId: string): CollabProvider {
	const provider = new WebrtcProvider(`motoplaner-${roomId}`, routeDoc.doc, {
		signaling: [
			'wss://signaling.yjs.dev'
		]
	});

	let status: ConnectionStatus = 'connecting';
	let peersCount = 0;

	// Listen for connection events
	provider.on('status', (event: { connected: boolean }) => {
		status = event.connected ? 'connected' : 'connecting';
	});

	provider.on('peers', (event: { webrtcPeers: string[] }) => {
		peersCount = event.webrtcPeers.length;
	});

	// Detect errors
	provider.on('synced', () => {
		status = 'connected';
	});

	return {
		provider,
		get status() { return status; },
		get peersCount() { return peersCount; },
		roomId,
		destroy: () => {
			provider.destroy();
			status = 'disconnected';
		}
	};
}

// Generate a shareable URL for a room
export function generateShareUrl(roomId: string): string {
	const base = typeof window !== 'undefined' ? window.location.origin : '';
	return `${base}/edit/${roomId}`;
}
