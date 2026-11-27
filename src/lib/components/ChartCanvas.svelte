<script lang="ts">
	import { onDestroy } from 'svelte';
	import {
		Chart,
		BarController,
		BarElement,
		LineController,
		LineElement,
		PointElement,
		DoughnutController,
		ArcElement,
		CategoryScale,
		LinearScale,
		Tooltip,
		Legend,
		Filler,
		type ChartConfiguration
	} from 'chart.js';

	Chart.register(
		BarController,
		BarElement,
		LineController,
		LineElement,
		PointElement,
		DoughnutController,
		ArcElement,
		CategoryScale,
		LinearScale,
		Tooltip,
		Legend,
		Filler
	);

	let {
		config,
		heightClass = 'h-64'
	}: {
		config: ChartConfiguration;
		heightClass?: string;
	} = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let chartInstance: Chart | null = null;

	$effect(() => {
		const cfg = config;
		if (!canvasEl) return;

		if (chartInstance) {
			chartInstance.destroy();
			chartInstance = null;
		}
		chartInstance = new Chart(canvasEl, cfg);

		return () => {
			if (chartInstance) {
				chartInstance.destroy();
				chartInstance = null;
			}
		};
	});

	onDestroy(() => {
		if (chartInstance) {
			chartInstance.destroy();
			chartInstance = null;
		}
	});
</script>

<div class="relative w-full {heightClass}">
	<canvas bind:this={canvasEl}></canvas>
</div>
