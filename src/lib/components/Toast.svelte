<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import { CheckCircle2, AlertCircle, Info } from 'lucide-svelte';
</script>

{#if appStore.toasts.length > 0}
	<div class="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
		{#each appStore.toasts as toast (toast.id)}
			<div
				class="pointer-events-auto flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-lg border transition-all
				{toast.kind === 'success'
					? 'bg-emerald-900 text-white border-emerald-700'
					: toast.kind === 'error'
						? 'bg-rose-700 text-white border-rose-600'
						: 'bg-stone-800 text-white border-stone-700'}"
			>
				{#if toast.kind === 'success'}
					<CheckCircle2 class="w-4 h-4 shrink-0 text-emerald-300" />
				{:else if toast.kind === 'error'}
					<AlertCircle class="w-4 h-4 shrink-0 text-rose-200" />
				{:else}
					<Info class="w-4 h-4 shrink-0 text-stone-300" />
				{/if}
				<span>{toast.message}</span>
			</div>
		{/each}
	</div>
{/if}
