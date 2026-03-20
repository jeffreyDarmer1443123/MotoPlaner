import type { Awareness } from 'y-protocols/awareness';
import type { PeerPresence } from '$lib/types';

const COLORS = ['#e94560', '#4ecca3', '#ffc107', '#3498db', '#9b59b6', '#e67e22', '#1abc9c', '#e74c3c'];

function getRandomColor(): string {
	return COLORS[Math.floor(Math.random() * COLORS.length)];
}

function getRandomName(): string {
	const adjectives = ['Schneller', 'Mutiger', 'Wilder', 'Cooler', 'Starker'];
	const nouns = ['Biker', 'Fahrer', 'Rider', 'Cruiser', 'Racer'];
	const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
	const noun = nouns[Math.floor(Math.random() * nouns.length)];
	return `${adj} ${noun}`;
}

export class AwarenessManager {
	private awareness: Awareness;
	private _peers: Map<number, PeerPresence> = new Map();
	private _localName: string;
	private _localColor: string;

	constructor(awareness: Awareness) {
		this.awareness = awareness;
		this._localName = getRandomName();
		this._localColor = getRandomColor();

		// Set local state
		this.awareness.setLocalStateField('user', {
			name: this._localName,
			color: this._localColor,
			cursor: null
		});

		// Listen for changes
		this.awareness.on('change', () => {
			this.updatePeers();
		});

		this.updatePeers();
	}

	get localName(): string { return this._localName; }
	get localColor(): string { return this._localColor; }
	get peers(): Map<number, PeerPresence> { return this._peers; }

	setLocalName(name: string): void {
		this._localName = name;
		this.awareness.setLocalStateField('user', {
			name: this._localName,
			color: this._localColor,
			cursor: this.getLocalCursor()
		});
	}

	updateCursor(lat: number, lng: number): void {
		this.awareness.setLocalStateField('user', {
			name: this._localName,
			color: this._localColor,
			cursor: { lat, lng }
		});
	}

	clearCursor(): void {
		this.awareness.setLocalStateField('user', {
			name: this._localName,
			color: this._localColor,
			cursor: null
		});
	}

	private getLocalCursor(): { lat: number; lng: number } | null {
		const state = this.awareness.getLocalState();
		return state?.user?.cursor ?? null;
	}

	private updatePeers(): void {
		this._peers = new Map();
		const states = this.awareness.getStates();
		const localId = this.awareness.clientID;

		states.forEach((state, clientId) => {
			if (clientId !== localId && state.user) {
				this._peers.set(clientId, {
					name: state.user.name || 'Unbekannt',
					color: state.user.color || '#999',
					cursor: state.user.cursor || null
				});
			}
		});
	}

	destroy(): void {
		this.awareness.setLocalState(null);
	}
}
