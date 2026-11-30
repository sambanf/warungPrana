<script lang="ts">
	import { page } from '$app/state';
	import { appStore } from '$lib/stores.svelte';
	import type { MonthLedgerResponse, TransactionWithBalance } from '$lib/types';
	import {
		formatDateDayMonth,
		formatInputNumber,
		formatMonthLabel,
		formatRupiah,
		getChannelBadgeStyle,
		getCurrentMonthStr,
		getTodayDateStr,
		parseRupiahInput,
		shiftMonth
	} from '$lib/format';
	import {
		ChevronLeft,
		ChevronRight,
		Download,
		Search,
		ArrowDownLeft,
		ArrowUpRight,
		Wallet,
		Pencil,
		Sparkles,
		Calendar,
		SlidersHorizontal
	} from 'lucide-svelte';

	let currentMonth = $state(getCurrentMonthStr());
	let search = $state('');
	let typeFilter = $state<'ALL' | 'IN' | 'OUT'>('ALL');
	let channelFilter = $state<string>('ALL');

	let ledger = $state<MonthLedgerResponse | null>(null);
	let loading = $state(true);

	// First-time opening balance quick setup
	let openingInput = $state('');
	let savingOpening = $state(false);

	$effect(() => {
		const qMonth = page.url.searchParams.get('month');
		if (qMonth && /^\d{4}-\d{2}$/.test(qMonth)) {
			currentMonth = qMonth;
		}
	});

	async function fetchLedger() {
		loading = true;
		try {
			const params = new URLSearchParams({ month: currentMonth });
			if (search.trim()) params.set('search', search.trim());
			if (typeFilter !== 'ALL') params.set('type', typeFilter);
			if (channelFilter !== 'ALL') params.set('channel', channelFilter);

			const res = await fetch(`/api/transactions?${params.toString()}`);
			if (res.ok) {
				ledger = await res.json();
			}
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		// Track reactive dependencies
		void currentMonth;
		void search;
		void typeFilter;
		void channelFilter;
		void appStore.refreshCounter;
		fetchLedger();
	});

	let defaultModalDate = $derived.by(() => {
		const today = getTodayDateStr();
		if (today.startsWith(currentMonth)) return today;
		return `${currentMonth}-01`;
	});

	// Running balance is computed oldest→newest on the server; display newest first.
	let txDesc = $derived(ledger ? [...ledger.transactions].reverse() : []);

	let groupedByDate = $derived.by(() => {
		if (!ledger) return [];
		const map = new Map<string, TransactionWithBalance[]>();
		for (const tx of txDesc) {
			const arr = map.get(tx.date) || [];
			arr.push(tx);
			map.set(tx.date, arr);
		}
		return [...map.entries()].map(([date, items]) => ({ date, items }));
	});

	let channelEntries = $derived.by(() => {
		if (!ledger) return [];
		return Object.entries(ledger.summary.in_by_channel).sort((a, b) => b[1] - a[1]);
	});

	async function saveQuickOpening() {
		savingOpening = true;
		try {
			const val = parseRupiahInput(openingInput, true);
			const res = await fetch('/api/settings', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ opening_balance: val, opening_configured: true })
			});
			if (res.ok) {
				appStore.settings = await res.json();
				appStore.notify('Saldo awal berhasil disimpan');
				appStore.triggerRefresh();
			}
		} finally {
			savingOpening = false;
		}
	}

	async function skipQuickOpening() {
		const res = await fetch('/api/settings', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ opening_configured: true })
		});
		if (res.ok) {
			appStore.settings = await res.json();
		}
	}

	function resetFilters() {
		search = '';
		typeFilter = 'ALL';
		channelFilter = 'ALL';
	}
</script>

<div class="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
	<!-- Top Bar: Month Navigation & Quick Actions -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
				<div class="px-3 min-w-[150px] text-center">
					<div class="text-sm sm:text-base font-bold text-stone-900">
						{formatMonthLabel(currentMonth)}
					</div>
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
					class="px-3 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-600 flex items-center gap-1.5 cursor-pointer"
				>
					<Calendar class="w-3.5 h-3.5" />
					Bulan Ini
				</button>
			{/if}
		</div>

		<div class="flex items-center gap-2 flex-wrap">
			<a
				download
				href="/api/export/excel?type=month&month={currentMonth}"
				class="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 hover:border-teal-300 hover:bg-teal-50/50 text-stone-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition"
			>
				<Download class="w-4 h-4 text-teal-700" />
				Export Excel
			</a>
			<button
				type="button"
				onclick={() => appStore.openNewTx('IN', defaultModalDate)}
				class="hidden sm:inline-flex px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold items-center gap-1.5 shadow-xs transition cursor-pointer"
			>
				<ArrowDownLeft class="w-4 h-4" />
				Pemasukan
			</button>
			<button
				type="button"
				onclick={() => appStore.openNewTx('OUT', defaultModalDate)}
				class="hidden sm:inline-flex px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold items-center gap-1.5 shadow-xs transition cursor-pointer"
			>
				<ArrowUpRight class="w-4 h-4" />
				Pengeluaran
			</button>
		</div>
	</div>

	<!-- First-Time Setup Card: Opening Balance -->
	{#if !appStore.settings.opening_configured && ledger && ledger.total_transactions_all_time === 0}
		<div class="bg-gradient-to-br from-teal-700 to-emerald-800 rounded-3xl p-5 sm:p-6 text-white shadow-md">
			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div class="space-y-1">
					<div class="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-100 bg-white/15 px-2.5 py-1 rounded-full">
						<Sparkles class="w-3.5 h-3.5" />
						Selamat datang di Buku Kas {appStore.settings.shop_name}
					</div>
					<h2 class="text-lg font-bold">Atur Saldo Awal (opsional)</h2>
					<p class="text-xs sm:text-sm text-teal-50/90 max-w-xl">
						Masukkan saldo terakhir dari Excel kamu agar saldo berjalan langsung nyambung (bisa angka minus seperti <code class="bg-white/15 px-1.5 py-0.5 rounded">-484.636</code> atau positif seperti <code class="bg-white/15 px-1.5 py-0.5 rounded">664.363</code>).
					</p>
				</div>

				<form
					onsubmit={(e) => {
						e.preventDefault();
						saveQuickOpening();
					}}
					class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0"
				>
					<div class="relative">
						<span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-teal-200">Rp</span>
						<input
							type="text"
							inputmode="text"
							placeholder="0 atau -484.636"
							value={openingInput}
							oninput={(e) => (openingInput = formatInputNumber(e.currentTarget.value, true))}
							class="w-full sm:w-44 rounded-xl bg-white/15 border border-white/25 pl-9 pr-3 py-2.5 text-sm font-bold text-white placeholder:text-teal-200/70 focus:bg-white/20 focus:outline-none tabular-nums"
						/>
					</div>
					<button
						type="submit"
						disabled={savingOpening}
						class="px-4 py-2.5 rounded-xl bg-white text-teal-900 hover:bg-teal-50 font-bold text-sm transition cursor-pointer"
					>
						Simpan
					</button>
					<button
						type="button"
						onclick={skipQuickOpening}
						class="px-3 py-2.5 rounded-xl text-xs font-semibold text-teal-100 hover:bg-white/10 transition cursor-pointer"
					>
						Mulai Rp 0
					</button>
				</form>
			</div>
		</div>
	{/if}

	<!-- KPI Cards -->
	<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
		<!-- Saldo Awal -->
		<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
			<div class="flex items-center justify-between mb-1.5">
				<span class="text-xs font-semibold text-stone-500">Saldo Awal Bulan</span>
				<Wallet class="w-4 h-4 text-stone-400" />
			</div>
			<div
				class="text-base sm:text-xl font-bold tabular-nums tracking-tight
				{(ledger?.summary.opening_balance ?? 0) < 0 ? 'text-rose-700' : 'text-stone-900'}"
			>
				{ledger ? formatRupiah(ledger.summary.opening_balance) : '—'}
			</div>
			<p class="text-[11px] text-stone-400 mt-1">Bawaan bulan sebelumnya</p>
		</div>

		<!-- Total IN -->
		<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
			<div class="flex items-center justify-between mb-1.5">
				<span class="text-xs font-semibold text-stone-500">Total Masuk (IN)</span>
				<span class="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
					<ArrowDownLeft class="w-3.5 h-3.5" />
				</span>
			</div>
			<div class="text-base sm:text-xl font-bold text-emerald-700 tabular-nums tracking-tight">
				{ledger ? formatRupiah(ledger.summary.total_in) : '—'}
			</div>
			<div class="flex flex-wrap gap-1 mt-1.5">
				{#each channelEntries.slice(0, 3) as [ch, amt]}
					<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 tabular-nums">
						{ch}: {formatRupiah(amt, { compact: true })}
					</span>
				{:else}
					<span class="text-[11px] text-stone-400">Belum ada pemasukan</span>
				{/each}
			</div>
		</div>

		<!-- Total OUT -->
		<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
			<div class="flex items-center justify-between mb-1.5">
				<span class="text-xs font-semibold text-stone-500">Total Keluar (OUT)</span>
				<span class="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
					<ArrowUpRight class="w-3.5 h-3.5" />
				</span>
			</div>
			<div class="text-base sm:text-xl font-bold text-rose-700 tabular-nums tracking-tight">
				{ledger ? formatRupiah(ledger.summary.total_out) : '—'}
			</div>
			<div class="flex flex-wrap gap-1 mt-1.5">
				{#if ledger && ledger.summary.total_out > 0}
					<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 tabular-nums">
						Payout: {formatRupiah(ledger.summary.out_payout, { compact: true })}
					</span>
					<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 tabular-nums">
						Barang: {formatRupiah(ledger.summary.out_barang, { compact: true })}
					</span>
				{:else}
					<span class="text-[11px] text-stone-400">Belum ada pengeluaran</span>
				{/if}
			</div>
		</div>

		<!-- Saldo Akhir -->
		<div
			class="rounded-2xl p-4 border shadow-2xs
			{(ledger?.summary.closing_balance ?? 0) < 0
				? 'bg-rose-50/70 border-rose-200'
				: 'bg-teal-50/70 border-teal-200'}"
		>
			<div class="flex items-center justify-between mb-1.5">
				<span
					class="text-xs font-semibold
					{(ledger?.summary.closing_balance ?? 0) < 0 ? 'text-rose-800' : 'text-teal-800'}"
				>
					Saldo Akhir
				</span>
				{#if ledger}
					<span
						class="text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums
						{ledger.summary.net >= 0
							? 'bg-emerald-100 text-emerald-800'
							: 'bg-rose-100 text-rose-800'}"
					>
						{formatRupiah(ledger.summary.net, { showSign: true, compact: true })}
					</span>
				{/if}
			</div>
			<div
				class="text-base sm:text-xl font-extrabold tabular-nums tracking-tight
				{(ledger?.summary.closing_balance ?? 0) < 0 ? 'text-rose-800' : 'text-teal-900'}"
			>
				{ledger ? formatRupiah(ledger.summary.closing_balance) : '—'}
			</div>
			<p class="text-[11px] text-stone-500 mt-1">
				{ledger ? `${ledger.summary.tx_count} transaksi bulan ini` : ''}
			</p>
		</div>
	</div>

	<!-- Mobile Quick Entry Shortcut Bar -->
	<div class="grid grid-cols-2 gap-2.5 sm:hidden">
		<button
			type="button"
			onclick={() => appStore.openNewTx('IN', defaultModalDate)}
			class="py-2.5 px-3 rounded-xl bg-emerald-600 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
		>
			<ArrowDownLeft class="w-4 h-4" />
			Catat Pemasukan
		</button>
		<button
			type="button"
			onclick={() => appStore.openNewTx('OUT', defaultModalDate)}
			class="py-2.5 px-3 rounded-xl bg-rose-600 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
		>
			<ArrowUpRight class="w-4 h-4" />
			Catat Pengeluaran
		</button>
	</div>

	<!-- Search & Filter Bar -->
	<div class="bg-white rounded-2xl border border-stone-200/80 p-3 sm:p-4 space-y-3 shadow-2xs">
		<div class="flex flex-col sm:flex-row gap-2.5">
			<div class="relative flex-1">
				<Search class="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
				<input
					type="search"
					placeholder="Cari nama pelanggan, barang, atau catatan..."
					bind:value={search}
					class="w-full rounded-xl bg-stone-50 border border-stone-200 pl-10 pr-4 py-2 text-sm text-stone-900 focus:bg-white focus:border-teal-600 focus:outline-none"
				/>
			</div>

			<div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
				<SlidersHorizontal class="w-3.5 h-3.5 text-stone-400 shrink-0 hidden sm:block mr-1" />
				{#each [
					{ id: 'ALL', label: 'Semua' },
					{ id: 'IN', label: 'Masuk' },
					{ id: 'OUT', label: 'Keluar' }
				] as tab}
					<button
						type="button"
						onclick={() => {
							typeFilter = tab.id as 'ALL' | 'IN' | 'OUT';
							channelFilter = 'ALL';
						}}
						class="px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer
						{typeFilter === tab.id && channelFilter === 'ALL'
							? 'bg-stone-900 text-white'
							: 'bg-stone-100 text-stone-600 hover:bg-stone-200/70'}"
					>
						{tab.label}
					</button>
				{/each}

				<div class="w-px h-5 bg-stone-200 mx-0.5 shrink-0"></div>

				{#each [...appStore.settings.payment_channels, 'PAYOUT', 'BARANG'] as ch}
					<button
						type="button"
						onclick={() => {
							channelFilter = channelFilter === ch ? 'ALL' : ch;
							typeFilter = 'ALL';
						}}
						class="px-2.5 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer
						{channelFilter === ch
							? 'bg-teal-700 text-white'
							: 'bg-stone-100 text-stone-600 hover:bg-stone-200/70'}"
					>
						{ch}
					</button>
				{/each}
			</div>
		</div>
	</div>

	<!-- Ledger Table (Desktop) & Cards (Mobile) -->
	{#if loading && !ledger}
		<div class="bg-white rounded-2xl border border-stone-200 p-10 text-center text-sm text-stone-400">
			Memuat buku kas...
		</div>
	{:else if ledger && ledger.transactions.length === 0}
		<div class="bg-white rounded-3xl border border-dashed border-stone-300 p-10 text-center space-y-3">
			<div class="w-12 h-12 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
				<Wallet class="w-6 h-6" />
			</div>
			{#if search || typeFilter !== 'ALL' || channelFilter !== 'ALL'}
				<h3 class="font-bold text-stone-800">Tidak ada transaksi yang cocok</h3>
				<p class="text-xs text-stone-500">Coba ubah kata kunci pencarian atau filter metode.</p>
				<button
					type="button"
					onclick={resetFilters}
					class="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
				>
					Reset Filter
				</button>
			{:else}
				<h3 class="font-bold text-stone-800">
					Belum ada transaksi di {formatMonthLabel(currentMonth)}
				</h3>
				<p class="text-xs text-stone-500 max-w-sm mx-auto">
					Mulai catat transferan masuk (BCA / DANA) atau pengeluaran (Payout / Belanja Barang) harian toko di sini.
				</p>
				<div class="flex items-center justify-center gap-2 pt-1">
					<button
						type="button"
						onclick={() => appStore.openNewTx('IN', defaultModalDate)}
						class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
					>
						+ Catat Pemasukan
					</button>
					<button
						type="button"
						onclick={() => appStore.openNewTx('OUT', defaultModalDate)}
						class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
					>
						- Catat Pengeluaran
					</button>
				</div>
			{/if}
		</div>
	{:else if ledger}
		<!-- Desktop Table -->
		<div class="hidden md:block bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="bg-stone-50 border-b border-stone-200/80 text-xs font-bold text-stone-500 uppercase tracking-wider">
							<th class="py-3 px-4 text-left w-28">Tanggal</th>
							<th class="py-3 px-3 text-left w-28">Metode</th>
							<th class="py-3 px-3 text-left">Pelanggan / Keterangan</th>
							<th class="py-3 px-4 text-right w-36">IN (Masuk)</th>
							<th class="py-3 px-4 text-right w-36">OUT (Keluar)</th>
							<th class="py-3 px-4 text-right w-40">Saldo</th>
							<th class="py-3 px-3 text-center w-14"></th>
						</tr>
					</thead>
					<tbody class="divide-y divide-stone-100">

						{#each txDesc as tx (tx.id)}
							<tr
								onclick={() => appStore.openEditTx(tx)}
								class="hover:bg-teal-50/40 transition cursor-pointer group"
							>
								<td class="py-3 px-4 text-xs font-semibold text-stone-600 whitespace-nowrap">
									{formatDateDayMonth(tx.date)}
								</td>
								<td class="py-3 px-3 whitespace-nowrap">
									<span
										class="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-bold border {getChannelBadgeStyle(tx.channel, tx.type)}"
									>
										{tx.channel}
									</span>
								</td>
								<td class="py-3 px-3">
									<div class="font-semibold text-stone-900">
										{tx.type === 'IN' ? tx.customer_name || tx.description || '—' : tx.description}
									</div>
									{#if tx.category && tx.type === 'OUT' && tx.channel.toUpperCase() !== 'PAYOUT'}
										<span class="inline-block text-[11px] text-stone-500 mr-2">
											{tx.category}
										</span>
									{/if}
									{#if tx.notes}
										<span class="text-[11px] text-stone-400">· {tx.notes}</span>
									{/if}
								</td>
								<td class="py-3 px-4 text-right font-bold tabular-nums text-emerald-700 whitespace-nowrap">
									{tx.type === 'IN' ? formatRupiah(tx.amount) : ''}
								</td>
								<td class="py-3 px-4 text-right font-bold tabular-nums text-rose-700 whitespace-nowrap">
									{tx.type === 'OUT' ? formatRupiah(tx.amount) : ''}
								</td>
								<td
									class="py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap
									{tx.running_balance < 0 ? 'text-rose-700' : 'text-stone-900'}"
								>
									{formatRupiah(tx.running_balance)}
								</td>
								<td class="py-3 px-3 text-center">
									<span class="opacity-0 group-hover:opacity-100 inline-flex w-7 h-7 rounded-lg bg-stone-100 text-stone-500 items-center justify-center transition">
										<Pencil class="w-3.5 h-3.5" />
									</span>
								</td>
							</tr>
						{/each}

						<!-- Opening Balance Row -->
						{#if !search && typeFilter === 'ALL' && channelFilter === 'ALL'}
							<tr class="bg-stone-50/70">
								<td class="py-3 px-4 text-xs font-semibold text-stone-600 whitespace-nowrap">{formatDateDayMonth(`${currentMonth}-01`)}</td>
								<td class="py-3 px-3">
									<span class="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-bold border bg-stone-100 text-stone-700 border-stone-200">
										SALDO AWAL
									</span>
								</td>
								<td class="py-3 px-3 text-xs font-medium text-stone-500">
									Saldo bawaan dari bulan sebelumnya
								</td>
								<td class="py-3 px-4 text-right text-stone-300">—</td>
								<td class="py-3 px-4 text-right text-stone-300">—</td>
								<td
									class="py-3 px-4 text-right font-bold tabular-nums
									{ledger.summary.opening_balance < 0 ? 'text-rose-700' : 'text-stone-800'}"
								>
									{formatRupiah(ledger.summary.opening_balance)}
								</td>
								<td></td>
							</tr>
						{/if}
					</tbody>
					<tfoot>
						<tr class="bg-teal-50/70 border-t-2 border-teal-200 font-bold">
							<td colspan="3" class="py-3.5 px-4 text-xs text-teal-900">
								TOTAL {formatMonthLabel(currentMonth).toUpperCase()} ({ledger.summary.tx_count} transaksi)
							</td>
							<td class="py-3.5 px-4 text-right tabular-nums text-emerald-800">
								{formatRupiah(ledger.summary.total_in)}
							</td>
							<td class="py-3.5 px-4 text-right tabular-nums text-rose-800">
								{formatRupiah(ledger.summary.total_out)}
							</td>
							<td
								class="py-3.5 px-4 text-right tabular-nums
								{ledger.summary.closing_balance < 0 ? 'text-rose-800' : 'text-teal-900'}"
							>
								{formatRupiah(ledger.summary.closing_balance)}
							</td>
							<td></td>
						</tr>
					</tfoot>
				</table>
			</div>
		</div>

		<!-- Mobile Date-Grouped Cards -->
		<div class="md:hidden space-y-3">
			{#each groupedByDate as group (group.date)}
				<div class="bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-2xs">
					<div class="px-3.5 py-2 bg-stone-50 border-b border-stone-100 flex items-center justify-between">
						<span class="text-xs font-bold text-stone-700">{formatDateDayMonth(group.date)}</span>
						<span class="text-[11px] text-stone-400">{group.items.length} transaksi</span>
					</div>
					<div class="divide-y divide-stone-100">
						{#each group.items as tx (tx.id)}
							<button
								type="button"
								onclick={() => appStore.openEditTx(tx)}
								class="w-full px-3.5 py-3 text-left active:bg-stone-50 flex items-start justify-between gap-3 cursor-pointer"
							>
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-1.5 mb-0.5 flex-wrap">
										<span
											class="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border {getChannelBadgeStyle(tx.channel, tx.type)}"
										>
											{tx.channel}
										</span>
										{#if tx.category && tx.type === 'OUT' && tx.channel.toUpperCase() !== 'PAYOUT'}
											<span class="text-[10px] font-medium text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded">
												{tx.category}
											</span>
										{/if}
									</div>
									<div class="font-semibold text-sm text-stone-900 truncate">
										{tx.type === 'IN' ? tx.customer_name || tx.description || 'Transfer Masuk' : tx.description}
									</div>
									{#if tx.notes}
										<div class="text-[11px] text-stone-400 truncate">{tx.notes}</div>
									{/if}
								</div>

								<div class="text-right shrink-0">
									<div
										class="text-sm font-bold tabular-nums
										{tx.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}"
									>
										{tx.type === 'IN' ? '+' : '-'}{formatRupiah(tx.amount)}
									</div>
									<div
										class="text-[11px] font-medium tabular-nums mt-0.5
										{tx.running_balance < 0 ? 'text-rose-500' : 'text-stone-400'}"
									>
										Saldo {formatRupiah(tx.running_balance)}
									</div>
								</div>
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
