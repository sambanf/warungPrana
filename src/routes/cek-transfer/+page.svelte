<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { appStore } from '$lib/stores.svelte';
	import type { Transaction, TransferCheckResponse } from '$lib/types';
	import {
		formatDateShort,
		formatMonthLabel,
		formatRupiah,
		getChannelBadgeStyle,
		getCurrentMonthStr,
		shiftMonth
	} from '$lib/format';
	import {
		ChevronLeft,
		ChevronRight,
		Calendar,
		Search,
		CheckCheck,
		Undo2,
		X,
		CircleCheck,
		Circle,
		ListChecks
	} from 'lucide-svelte';

	type Status = 'unchecked' | 'checked' | 'all';

	let currentMonth = $state(getCurrentMonthStr());
	let kind = $state<'IN' | 'PAYOUT'>('IN');
	let channel = $state('ALL');
	let status = $state<Status>('unchecked');
	let search = $state('');

	let data = $state<TransferCheckResponse | null>(null);
	let loading = $state(true);
	let saving = $state(false);
	const selected = new SvelteSet<number>();

	async function fetchData() {
		loading = true;
		try {
			const params = new URLSearchParams({ month: currentMonth, kind, status });
			if (channel !== 'ALL') params.set('channel', channel);
			if (search.trim()) params.set('search', search.trim());
			const res = await fetch(`/api/transfers?${params}`);
			if (res.ok) data = await res.json();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void currentMonth;
		void kind;
		void channel;
		void status;
		void search;
		void appStore.refreshCounter;
		selected.clear();
		fetchData();
	});

	// Switching kind or month resets the channel filter (PAYOUT has a single channel).
	function setKind(k: 'IN' | 'PAYOUT') {
		kind = k;
		channel = 'ALL';
	}

	let groups = $derived.by(() => {
		if (!data) return [];
		const map = new Map<string, Transaction[]>();
		for (const tx of data.transactions) {
			const arr = map.get(tx.date) || [];
			arr.push(tx);
			map.set(tx.date, arr);
		}
		return [...map.entries()].map(([date, items]) => ({
			date,
			items,
			total: items.reduce((s, t) => s + t.amount, 0),
			uncheckedIds: items.filter((t) => !t.checked_at).map((t) => t.id)
		}));
	});

	let visibleIds = $derived(data ? data.transactions.map((t) => t.id) : []);
	let allVisibleSelected = $derived(visibleIds.length > 0 && visibleIds.every((id) => selected.has(id)));
	let selectedTx = $derived(data ? data.transactions.filter((t) => selected.has(t.id)) : []);
	let selectedAmount = $derived(selectedTx.reduce((s, t) => s + t.amount, 0));
	let selectedHasUnchecked = $derived(selectedTx.some((t) => !t.checked_at));
	let selectedHasChecked = $derived(selectedTx.some((t) => t.checked_at));
	let progress = $derived(
		data && data.totals.count > 0 ? Math.round((data.totals.checked_count / data.totals.count) * 100) : 0
	);

	function toggle(id: number) {
		if (selected.has(id)) selected.delete(id);
		else selected.add(id);
	}

	function toggleGroup(ids: number[]) {
		const all = ids.every((id) => selected.has(id));
		for (const id of ids) {
			if (all) selected.delete(id);
			else selected.add(id);
		}
	}

	function toggleAllVisible() {
		if (allVisibleSelected) selected.clear();
		else for (const id of visibleIds) selected.add(id);
	}

	async function mark(ids: number[], checked: boolean) {
		if (ids.length === 0) return;
		saving = true;
		try {
			const res = await fetch('/api/transfers', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ids, checked })
			});
			const out = await res.json();
			if (!res.ok) {
				appStore.notify(out.error || 'Gagal menyimpan status cek', 'error');
				return;
			}
			appStore.notify(checked ? `${out.updated} transaksi ditandai sudah dicek` : `${out.updated} transaksi dibatalkan ceknya`);
			selected.clear();
			await fetchData();
		} finally {
			saving = false;
		}
	}

	function displayName(tx: Transaction) {
		if (tx.type === 'IN') return tx.customer_name || 'Tanpa nama';
		return tx.notes || 'Payout Kas';
	}

	function pct(c: { count: number; checked_count: number }) {
		return c.count ? Math.round((c.checked_count / c.count) * 100) : 0;
	}

	const statusTabs: { value: Status; label: string }[] = [
		{ value: 'unchecked', label: 'Belum Dicek' },
		{ value: 'checked', label: 'Sudah Dicek' },
		{ value: 'all', label: 'Semua' }
	];
</script>

<div class="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5 {selected.size > 0 ? 'pb-28 lg:pb-24' : ''}">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h1 class="text-xl font-bold text-stone-900">Cek Transfer</h1>
			<p class="text-xs text-stone-500">Cocokkan catatan dengan mutasi bank / e-wallet, lalu centang sekaligus.</p>
		</div>
		<div class="flex items-center gap-2">
			<div class="flex items-center bg-white rounded-2xl border border-stone-200 shadow-2xs p-1">
				<button
					type="button"
					onclick={() => (currentMonth = shiftMonth(currentMonth, -1))}
					aria-label="Bulan sebelumnya"
					class="w-9 h-9 rounded-xl hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
				>
					<ChevronLeft class="w-5 h-5" />
				</button>
				<div class="px-2 min-w-[130px] text-center text-sm font-bold text-stone-900">
					{formatMonthLabel(currentMonth)}
				</div>
				<button
					type="button"
					onclick={() => (currentMonth = shiftMonth(currentMonth, 1))}
					aria-label="Bulan berikutnya"
					class="w-9 h-9 rounded-xl hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
				>
					<ChevronRight class="w-5 h-5" />
				</button>
			</div>
			{#if currentMonth !== getCurrentMonthStr()}
				<button
					type="button"
					onclick={() => (currentMonth = getCurrentMonthStr())}
					class="px-3 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-600 flex items-center gap-1.5 cursor-pointer"
				>
					<Calendar class="w-3.5 h-3.5" />
					<span class="hidden sm:inline">Bulan Ini</span>
				</button>
			{/if}
		</div>
	</div>

	<!-- Kind toggle -->
	<div class="inline-flex w-full sm:w-auto bg-stone-100 rounded-2xl p-1" role="tablist" aria-label="Jenis transaksi">
		{#each [{ v: 'IN', l: 'Pemasukan' }, { v: 'PAYOUT', l: 'Payout (Tarik Kas)' }] as k}
			<button
				type="button"
				role="tab"
				aria-selected={kind === k.v}
				onclick={() => setKind(k.v as 'IN' | 'PAYOUT')}
				class="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer
				{kind === k.v ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500 hover:text-stone-800'}"
			>
				{k.l}
			</button>
		{/each}
	</div>

	<!-- Summary -->
	{#if data}
		<div class="grid grid-cols-1 md:grid-cols-3 gap-3">
			<div class="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-2xs md:col-span-1">
				<div class="flex items-center justify-between">
					<span class="text-xs font-semibold text-stone-500">Progres Cek Bulan Ini</span>
					<span class="text-xs font-bold text-teal-700 tabular-nums">{progress}%</span>
				</div>
				<div class="mt-2 h-2 rounded-full bg-stone-100 overflow-hidden">
					<div class="h-full bg-teal-600 transition-all" style="width: {progress}%"></div>
				</div>
				<div class="mt-3 grid grid-cols-2 gap-2 text-xs">
					<div>
						<div class="text-stone-500">Sudah ({data.totals.checked_count})</div>
						<div class="font-bold text-teal-700 tabular-nums">{formatRupiah(data.totals.checked_amount)}</div>
					</div>
					<div>
						<div class="text-stone-500">Belum ({data.totals.count - data.totals.checked_count})</div>
						<div class="font-bold text-amber-700 tabular-nums">
							{formatRupiah(data.totals.amount - data.totals.checked_amount)}
						</div>
					</div>
				</div>
			</div>

			<div class="md:col-span-2 flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 md:overflow-visible snap-x">
				{#each data.channels as c}
					{@const active = channel.toUpperCase() === c.channel.toUpperCase()}
					<button
						type="button"
						onclick={() => (channel = active ? 'ALL' : c.channel)}
						aria-pressed={active}
						class="snap-start shrink-0 w-[70%] sm:w-[45%] md:w-auto text-left bg-white rounded-2xl border p-3.5 shadow-2xs transition cursor-pointer
						{active ? 'border-teal-500 ring-2 ring-teal-500/20' : 'border-stone-200/80 hover:border-stone-300'}"
					>
						<div class="flex items-center justify-between gap-2">
							<span class="px-2 py-0.5 rounded-lg border text-[11px] font-bold {getChannelBadgeStyle(c.channel, kind === 'IN' ? 'IN' : 'OUT')}">
								{c.channel}
							</span>
							<span class="text-[11px] font-semibold text-stone-500 tabular-nums">
								{c.checked_count}/{c.count} dicek
							</span>
						</div>
						<div class="mt-2 h-1.5 rounded-full bg-stone-100 overflow-hidden">
							<div class="h-full bg-teal-600" style="width: {pct(c)}%"></div>
						</div>
						<div class="mt-2 flex items-baseline justify-between gap-2 text-xs">
							<span class="text-stone-500">Total</span>
							<span class="font-bold text-stone-900 tabular-nums">{formatRupiah(c.amount)}</span>
						</div>
						<div class="flex items-baseline justify-between gap-2 text-xs">
							<span class="text-stone-500">Belum dicek</span>
							<span class="font-semibold text-amber-700 tabular-nums">{formatRupiah(c.amount - c.checked_amount)}</span>
						</div>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Filters -->
	<div class="flex flex-col md:flex-row md:items-center gap-2.5">
		<div class="inline-flex bg-white border border-stone-200 rounded-xl p-1 shadow-2xs" role="tablist" aria-label="Status cek">
			{#each statusTabs as s}
				<button
					type="button"
					role="tab"
					aria-selected={status === s.value}
					onclick={() => (status = s.value)}
					class="flex-1 md:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer
					{status === s.value ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'}"
				>
					{s.label}
				</button>
			{/each}
		</div>
		<div class="relative flex-1">
			<Search class="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
			<input
				type="search"
				placeholder="Cari nama, catatan, nominal..."
				bind:value={search}
				class="w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
			/>
		</div>
		{#if visibleIds.length > 0}
			<button
				type="button"
				onclick={toggleAllVisible}
				class="px-3.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 flex items-center justify-center gap-1.5 cursor-pointer"
			>
				<ListChecks class="w-4 h-4 text-teal-700" />
				{allVisibleSelected ? 'Batal pilih semua' : `Pilih semua (${visibleIds.length})`}
			</button>
		{/if}
	</div>

	<!-- List -->
	{#if loading && !data}
		<div class="text-center text-sm text-stone-500 py-12">Memuat...</div>
	{:else if groups.length === 0}
		<div class="bg-white rounded-2xl border border-dashed border-stone-300 p-10 text-center">
			<CircleCheck class="w-10 h-10 mx-auto text-teal-600" />
			<p class="mt-2 text-sm font-semibold text-stone-800">
				{status === 'unchecked' && data && data.totals.count > 0 ? 'Semua transaksi sudah dicek 🎉' : 'Tidak ada transaksi'}
			</p>
			<p class="text-xs text-stone-500">Ganti filter atau bulan untuk melihat data lain.</p>
		</div>
	{:else}
		<div class="space-y-3 {loading ? 'opacity-60' : ''}">
			{#each groups as g (g.date)}
				{@const ids = g.items.map((t) => t.id)}
				{@const groupAll = ids.every((id) => selected.has(id))}
				<section class="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
					<header class="flex items-center gap-3 px-3.5 sm:px-4 py-2.5 bg-stone-50 border-b border-stone-100">
						<input
							type="checkbox"
							checked={groupAll}
							indeterminate={!groupAll && ids.some((id) => selected.has(id))}
							onchange={() => toggleGroup(ids)}
							aria-label="Pilih semua tanggal {formatDateShort(g.date)}"
							class="w-4.5 h-4.5 accent-teal-700 cursor-pointer"
						/>
						<div class="flex-1 min-w-0">
							<div class="text-sm font-bold text-stone-900">{formatDateShort(g.date)}</div>
							<div class="text-[11px] text-stone-500 tabular-nums">
								{g.items.length} transaksi · {formatRupiah(g.total)}
							</div>
						</div>
						{#if g.uncheckedIds.length > 0}
							<button
								type="button"
								disabled={saving}
								onclick={() => mark(g.uncheckedIds, true)}
								class="shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
							>
								<CheckCheck class="w-3.5 h-3.5" />
								<span class="hidden sm:inline">Cek semua</span>
								<span class="sm:hidden">Cek</span>
								<span class="tabular-nums">({g.uncheckedIds.length})</span>
							</button>
						{/if}
					</header>

					<ul class="divide-y divide-stone-100">
						{#each g.items as tx (tx.id)}
							<li>
								<label
									class="flex items-center gap-3 px-3.5 sm:px-4 py-2.5 cursor-pointer transition
									{selected.has(tx.id) ? 'bg-teal-50/70' : 'hover:bg-stone-50'}"
								>
									<input
										type="checkbox"
										checked={selected.has(tx.id)}
										onchange={() => toggle(tx.id)}
										class="w-4.5 h-4.5 accent-teal-700 cursor-pointer shrink-0"
									/>
									<div class="flex-1 min-w-0">
										<div class="flex items-center gap-2 min-w-0">
											<span class="text-sm font-semibold text-stone-900 truncate">{displayName(tx)}</span>
											<span class="shrink-0 px-1.5 py-0.5 rounded-md border text-[10px] font-bold {getChannelBadgeStyle(tx.channel, tx.type)}">
												{tx.channel}
											</span>
										</div>
										{#if tx.type === 'IN' && tx.notes}
											<div class="text-[11px] text-stone-500 truncate">{tx.notes}</div>
										{/if}
									</div>
									<div class="text-right shrink-0">
										<div class="text-sm font-bold tabular-nums {tx.type === 'IN' ? 'text-emerald-700' : 'text-amber-700'}">
											{formatRupiah(tx.amount)}
										</div>
										{#if tx.checked_at}
											<div class="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-700">
												<CircleCheck class="w-3 h-3" /> Sudah
											</div>
										{:else}
											<div class="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-400">
												<Circle class="w-3 h-3" /> Belum
											</div>
										{/if}
									</div>
								</label>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	{/if}
</div>

<!-- Batch action bar -->
{#if selected.size > 0}
	<div
		class="fixed inset-x-0 z-40 px-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5 lg:pl-64"
		role="region"
		aria-label="Aksi transaksi terpilih"
	>
		<div class="max-w-3xl mx-auto bg-stone-900 text-white rounded-2xl shadow-xl px-3 sm:px-4 py-2.5 flex items-center gap-2 sm:gap-3">
			<button
				type="button"
				onclick={() => selected.clear()}
				aria-label="Batal pilih"
				class="w-8 h-8 shrink-0 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
			>
				<X class="w-4 h-4" />
			</button>
			<div class="flex-1 min-w-0 leading-tight">
				<div class="text-xs text-stone-300">{selected.size} dipilih</div>
				<div class="text-sm font-bold tabular-nums truncate">{formatRupiah(selectedAmount)}</div>
			</div>
			{#if selectedHasChecked}
				<button
					type="button"
					disabled={saving}
					onclick={() => mark([...selected], false)}
					class="px-2.5 sm:px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
				>
					<Undo2 class="w-4 h-4" />
					<span class="hidden sm:inline">Batal Cek</span>
				</button>
			{/if}
			{#if selectedHasUnchecked}
				<button
					type="button"
					disabled={saving}
					onclick={() => mark([...selected], true)}
					class="px-3 sm:px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-stone-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
				>
					<CheckCheck class="w-4 h-4" />
					{saving ? 'Menyimpan...' : 'Tandai Sudah Dicek'}
				</button>
			{/if}
		</div>
	</div>
{/if}
