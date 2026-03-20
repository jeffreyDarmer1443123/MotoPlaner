export type WaypointType = 'start' | 'via' | 'stop' | 'end';
export type POIType = 'fuel' | 'rest' | 'sight' | 'hotel' | 'custom';

export interface Waypoint {
	id: string;
	lat: number;
	lng: number;
	type: WaypointType;
	name: string;
	notes: string;
}

export interface RouteSegment {
	fromWaypointId: string;
	toWaypointId: string;
	geometry: [number, number][]; // [lat, lng] pairs
	distance: number; // km
	duration: number; // minutes
}

export interface POI {
	id: string;
	lat: number;
	lng: number;
	type: POIType;
	name: string;
	notes: string;
}

export interface RouteMeta {
	id: string;
	name: string;
	description: string;
	created: number;
	updated: number;
	avoidHighways: boolean;
}

export interface PeerPresence {
	name: string;
	color: string;
	cursor: { lat: number; lng: number } | null;
}

export interface RouteListItem {
	id: string;
	name: string;
	updated: number;
	waypointCount: number;
}
