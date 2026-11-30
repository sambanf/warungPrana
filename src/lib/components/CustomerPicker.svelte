<script lang="ts">
	import type { CustomerWithStats } from '$lib/types';
	import { formatRupiah } from '$lib/format';
	import { Search, Check, X } from 'lucide-svelte';

	let {
		id,
		label,
		customers,
		value = $bindable(0),
		excludeId = 0,
		tone = 'teal'
	}: {
		id: string;
		label: string;
		customers: CustomerWithStats[];
		value?: number;
		excludeId?: number;
		tone?: 'teal' | 'rose';
	} = $props();

	let query = $state('');

	let sorted = $derived(
		[...customers].sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }))
	);
	let filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return sorted.filter(
			(c) =>
				c.id !== excludeId &&
				(!q || [c.name, c.area, c.account_name, c.phone].join(' ').toLowerCase().includes(q))
		);
	});
	let selected = $derived(customers.find((c) => c.id === value) ?? null);

	const activeCls = $derived(tone === 'rose' ? 'bg-rose-50 text-rose-800' : 'bg-teal-50 text-teal-800');
</script>

<div>
	<div class="flex items-center justify-between gap-2 mb-1">
		<label for="{id}-q" class="text-xs font-semibold text-stone-600">{label}</label>
		{#if selected}
			<span class="inline-flex items-center gap-1 max-w-[55%] px-2 py-0.5 rounded-lg text-[11px] font-bold {activeCls}">
				<span class="truncate">{selected.name}</span>
				<button type="button" onclick={() => (value = 0)} aria-label="Hapus pilihan" class="shrink-0 cursor-pointer">
					<X class="w-3 h-3" />
				</button>
			</span>
		{/if}
	</div>
	<div class="rounded-xl border border-stone-200 bg-white overflow-hidden focus-within:border-teal-600">
		<div class="relative border-b border-stone-100">
			<Search class="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
			<input
				id="{id}-q"
				type="search"
				autocomplete="off"
				bind:value={query}
				placeholder="Cari nama pelanggan..."
				class="w-full bg-stone-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:outline-none"
			/>
		</div>
		<ul class="max-h-40 overflow-y-auto divide-y divide-stone-50" role="listbox" aria-label={label}>
			{#each filtered as c (c.id)}
				<li role="option" aria-selected={value === c.id}>
					<button
						type="button"
						onclick={() => {
							value = c.id;
							query = '';
						}}
						class="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-sm cursor-pointer
						{value === c.id ? activeCls : 'hover:bg-stone-50 text-stone-800'}"
					>
						<span class="flex items-center gap-1.5 min-w-0">
							{#if value === c.id}<Check class="w-3.5 h-3.5 shrink-0" />{/if}
							<span class="truncate">{c.name}</span>
						</span>
						<span class="shrink-0 text-[11px] text-stone-400 tabular-nums">
							{c.tx_count}x · {formatRupiah(c.total_amount, { compact: true })}
						</span>
					</button>
				</li>
			{:else}
				<li class="px-3 py-3 text-xs text-stone-400 text-center">Tidak ditemukan</li>
			{/each}
		</ul>
	</div>
</div>
