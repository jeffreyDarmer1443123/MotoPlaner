<script lang="ts">
	import type { RouteSegment } from '$lib/types';
	import { getElevationProfile, type ElevationPoint } from '$lib/services/elevation';

	let {
		segments,
		onhover,
		onleave
	}: {
		segments: RouteSegment[];
		onhover?: (point: { lat: number; lng: number }) => void;
		onleave?: () => void;
	} = $props();

	let canvas: HTMLCanvasElement | null = $state(null);
	let container: HTMLDivElement | null = $state(null);
	let elevationData: ElevationPoint[] = $state([]);
	let isLoading: boolean = $state(false);
	let hasError: boolean = $state(false);
	let hoverInfo: { x: number; elevation: number; distance: number } | null = $state(null);

	const PADDING = { top: 16, right: 16, bottom: 28, left: 48 };

	// Fetch elevation data when segments change
	$effect(() => {
		const segs = segments;
		if (segs.length === 0) {
			elevationData = [];
			hasError = false;
			return;
		}

		// Collect all geometry points
		const allPoints: [number, number][] = [];
		for (const seg of segs) {
			for (const pt of seg.geometry) {
				allPoints.push(pt);
			}
		}

		if (allPoints.length < 2) {
			elevationData = [];
			return;
		}

		isLoading = true;
		hasError = false;

		getElevationProfile(allPoints).then((data) => {
			isLoading = false;
			if (data.length === 0) {
				hasError = true;
				elevationData = [];
			} else {
				elevationData = data;
			}
		});
	});

	// Draw the chart when data or canvas changes
	$effect(() => {
		const data = elevationData;
		const cvs = canvas;
		const ctr = container;
		if (!cvs || !ctr || data.length === 0) return;

		const rect = ctr.getBoundingClientRect();
		const dpr = window.devicePixelRatio || 1;
		cvs.width = rect.width * dpr;
		cvs.height = rect.height * dpr;
		cvs.style.width = `${rect.width}px`;
		cvs.style.height = `${rect.height}px`;

		const ctx = cvs.getContext('2d');
		if (!ctx) return;
		ctx.scale(dpr, dpr);

		drawChart(ctx, rect.width, rect.height, data);
	});

	function drawChart(
		ctx: CanvasRenderingContext2D,
		width: number,
		height: number,
		data: ElevationPoint[]
	) {
		const chartW = width - PADDING.left - PADDING.right;
		const chartH = height - PADDING.top - PADDING.bottom;

		// Compute ranges
		const minElev = Math.min(...data.map((d) => d.elevation));
		const maxElev = Math.max(...data.map((d) => d.elevation));
		const maxDist = data[data.length - 1].distance;
		const elevRange = maxElev - minElev || 1;
		const elevPadding = elevRange * 0.1;
		const yMin = minElev - elevPadding;
		const yMax = maxElev + elevPadding;

		// Clear
		ctx.clearRect(0, 0, width, height);

		// Background
		ctx.fillStyle = getComputedStyle(canvas!).getPropertyValue('--chart-bg') || '#16213e';
		ctx.fillRect(0, 0, width, height);

		// Helper functions
		function toX(dist: number): number {
			return PADDING.left + (dist / maxDist) * chartW;
		}
		function toY(elev: number): number {
			return PADDING.top + chartH - ((elev - yMin) / (yMax - yMin)) * chartH;
		}

		// Grid lines and labels
		ctx.strokeStyle = 'rgba(255,255,255,0.1)';
		ctx.lineWidth = 1;
		ctx.fillStyle = 'rgba(255,255,255,0.5)';
		ctx.font = '10px sans-serif';
		ctx.textAlign = 'right';

		const ySteps = 5;
		for (let i = 0; i <= ySteps; i++) {
			const elev = yMin + (i / ySteps) * (yMax - yMin);
			const y = toY(elev);
			ctx.beginPath();
			ctx.moveTo(PADDING.left, y);
			ctx.lineTo(width - PADDING.right, y);
			ctx.stroke();
			ctx.fillText(`${Math.round(elev)}m`, PADDING.left - 4, y + 3);
		}

		// X-axis labels
		ctx.textAlign = 'center';
		const xSteps = Math.min(5, Math.floor(maxDist / 10) || 1);
		for (let i = 0; i <= xSteps; i++) {
			const dist = (i / xSteps) * maxDist;
			const x = toX(dist);
			ctx.fillText(`${Math.round(dist)} km`, x, height - 4);
		}

		// Fill area under curve
		ctx.beginPath();
		ctx.moveTo(toX(data[0].distance), toY(data[0].elevation));
		for (let i = 1; i < data.length; i++) {
			ctx.lineTo(toX(data[i].distance), toY(data[i].elevation));
		}
		ctx.lineTo(toX(data[data.length - 1].distance), PADDING.top + chartH);
		ctx.lineTo(toX(data[0].distance), PADDING.top + chartH);
		ctx.closePath();

		const gradient = ctx.createLinearGradient(0, PADDING.top, 0, PADDING.top + chartH);
		gradient.addColorStop(0, 'rgba(78, 204, 163, 0.4)');
		gradient.addColorStop(1, 'rgba(78, 204, 163, 0.05)');
		ctx.fillStyle = gradient;
		ctx.fill();

		// Draw line
		ctx.beginPath();
		ctx.moveTo(toX(data[0].distance), toY(data[0].elevation));
		for (let i = 1; i < data.length; i++) {
			ctx.lineTo(toX(data[i].distance), toY(data[i].elevation));
		}
		ctx.strokeStyle = '#4ecca3';
		ctx.lineWidth = 2;
		ctx.stroke();

		// Hover crosshair
		if (hoverInfo) {
			const hx = hoverInfo.x;
			ctx.strokeStyle = 'rgba(255,255,255,0.4)';
			ctx.lineWidth = 1;
			ctx.setLineDash([4, 4]);
			ctx.beginPath();
			ctx.moveTo(hx, PADDING.top);
			ctx.lineTo(hx, PADDING.top + chartH);
			ctx.stroke();
			ctx.setLineDash([]);

			// Label
			ctx.fillStyle = 'rgba(255,255,255,0.9)';
			ctx.font = '11px sans-serif';
			ctx.textAlign = hx > width / 2 ? 'right' : 'left';
			const labelX = hx > width / 2 ? hx - 8 : hx + 8;
			ctx.fillText(`${Math.round(hoverInfo.elevation)} m`, labelX, PADDING.top + 14);
			ctx.fillText(`${hoverInfo.distance.toFixed(1)} km`, labelX, PADDING.top + 28);
		}
	}

	function handleMouseMove(e: MouseEvent) {
		if (!canvas || !container || elevationData.length === 0) return;

		const rect = container.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const chartW = rect.width - PADDING.left - PADDING.right;
		const relX = x - PADDING.left;

		if (relX < 0 || relX > chartW) {
			hoverInfo = null;
			onleave?.();
			return;
		}

		const maxDist = elevationData[elevationData.length - 1].distance;
		const hoverDist = (relX / chartW) * maxDist;

		// Find nearest data point
		let nearest = elevationData[0];
		let minDiff = Infinity;
		for (const pt of elevationData) {
			const diff = Math.abs(pt.distance - hoverDist);
			if (diff < minDiff) {
				minDiff = diff;
				nearest = pt;
			}
		}

		hoverInfo = { x, elevation: nearest.elevation, distance: nearest.distance };
		onhover?.({ lat: nearest.lat, lng: nearest.lng });

		// Redraw to show crosshair
		const ctx = canvas.getContext('2d');
		if (ctx) {
			const dpr = window.devicePixelRatio || 1;
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.scale(dpr, dpr);
			drawChart(ctx, rect.width, rect.height, elevationData);
		}
	}

	function handleMouseLeave() {
		hoverInfo = null;
		onleave?.();

		// Redraw without crosshair
		if (canvas && container && elevationData.length > 0) {
			const rect = container.getBoundingClientRect();
			const ctx = canvas.getContext('2d');
			if (ctx) {
				const dpr = window.devicePixelRatio || 1;
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.scale(dpr, dpr);
				drawChart(ctx, rect.width, rect.height, elevationData);
			}
		}
	}
</script>

<div class="elevation-profile" bind:this={container}>
	{#if isLoading}
		<div class="elevation-status">Hoehenprofil wird geladen...</div>
	{:else if hasError}
		<div class="elevation-status">Hoehenprofil nicht verfuegbar</div>
	{:else if elevationData.length === 0 && segments.length === 0}
		<div class="elevation-status">Keine Route vorhanden</div>
	{:else if elevationData.length > 0}
		<canvas
			bind:this={canvas}
			onmousemove={handleMouseMove}
			onmouseleave={handleMouseLeave}
		></canvas>
	{/if}
</div>

<style>
	.elevation-profile {
		width: 100%;
		height: 150px;
		background: var(--bg-card, #16213e);
		border-top: 1px solid var(--border, #2a2a4a);
		position: relative;
		--chart-bg: var(--bg-card, #16213e);
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		cursor: crosshair;
	}

	.elevation-status {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--text-secondary, #a0a0b8);
		font-size: 0.85rem;
	}
</style>
