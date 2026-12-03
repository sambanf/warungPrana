<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import type { InputLogAction, RecentInputsResponse, Transaction } from '$lib/types';
	import {
		formatDateShort,
		formatDateTimeId,
		formatRupiah,
		getChannelBadgeStyle,
		toLocalDateStr
	} from '$lib/format';
	import {
		ArrowLeft,
		ArrowDownLeft,
		ArrowUpRight,
		Clock,
		Calendar,
		Search,
		Pencil,
		ExternalLink,
		History,
		RefreshCw,
		AlertTriangle
	} from 'lucide-svelte';

	let tab = $state<'recent' | 'history'>('recent');
	let typeFilter = $state<'ALL' | 'IN' | 'OUT'>('ALL');
	let search = $state('');
	let limit = $state(50);

	let data = $state<RecentInputsResponse | null>(null);
	let loading = $state(true);

	async function loadLogs() {
		loading = true;
		try {
			const params = new URLSearchParams({ limit: String(limit) });
			if (typeFilter !== 'ALL') params.set('type', typeFilter);
			if (search.trim()) params.set('search', search.trim());
			const res = await fetch(`/api/logs?${params.toString()}`);
			if (res.ok) {
				data = await res.json();
			}
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void typeFilter;
		void search;
		void limit;
		void appStore.refreshCounter;
		loadLogs();
	});

	function isBackdated(tx: Transaction): boolean {
		const createdDay = toLocalDateStr(tx.created_at);
		return Boolean(createdDay && tx.date && tx.date !== createdDay);
	}

	function actionMeta(action: InputLogAction): { label: string; cls: string } {
		if (action === 'CREATE') {
			return { label: 'Tambah', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
		}
		if (action === 'UPDATE') {
			return { label: 'Ubah', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
		}
		return { label: 'Hapus', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
	}

	let canLoadMore = $derived.by(() => {
		if (!data || limit >= 200) return false;
		if (tab === 'recent') return data.transactions.length < data.total_transactions;
		return data.logs.length < data.total_logs;
	});
</script>

<div class="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
	<!-- Header -->
	<div class="flex items-start justify-between gap-3">
		<div class="flex items-center gap-3 min-w-0">
			<a
				href="/pengaturan"
				aria-label="Kembali ke Pengaturan"
				class="w-9 h-9 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-600 shrink-0 transition"
			>
				<ArrowLeft class="w-4 h-4" />
			</a>
			<div class="min-w-0">
				<h1 class="text-xl font-bold text-stone-900 truncate">Log Input Terbaru</h1>
				<p class="text-xs text-stone-500">
					Urut berdasarkan waktu input, memudahkan cek transaksi yang salah tanggal
				</p>
			</div>
		</div>

		<button
			type="button"
			onclick={loadLogs}
			disabled={loading}
			class="px-3 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-700 flex items-center gap-1.5 shrink-0 transition cursor-pointer disabled:opacity-50"
		>
			<RefreshCw class="w-3.5 h-3.5 {loading ? 'animate-spin' : ''}" />
			<span class="hidden sm:inline">Muat Ulang</span>
		</button>
	</div>

	<!-- Tabs -->
	<div class="grid grid-cols-2 gap-1.5 p-1 bg-stone-200/70 rounded-2xl">
		<button
			type="button"
			onclick={() => (tab = 'recent')}
			class="py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer
			{tab === 'recent'
				? 'bg-white text-teal-800 shadow-xs'
				: 'text-stone-600 hover:text-stone-900'}"
		>
			<Clock class="w-4 h-4" />
			<span>Input Terbaru</span>
			{#if data}
				<span class="text-[11px] px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-600 tabular-nums">
					{data.total_transactions}
				</span>
			{/if}
		</button>
		<button
			type="button"
			onclick={() => (tab = 'history')}
			class="py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer
			{tab === 'history'
				? 'bg-white text-teal-800 shadow-xs'
				: 'text-stone-600 hover:text-stone-900'}"
		>
			<History class="w-4 h-4" />
			<span>Riwayat Perubahan</span>
			{#if data}
				<span class="text-[11px] px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-600 tabular-nums">
					{data.total_logs}
				</span>
			{/if}
		</button>
	</div>

	<!-- Filter Bar -->
	<search class="bg-white rounded-2xl border border-stone-200/80 p-3 shadow-2xs flex flex-col sm:flex-row gap-2.5">
		<div class="relative flex-1">
			<Search class="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
			<label for="log-search" class="sr-only">Cari transaksi atau log</label>
			<input
				id="log-search"
				type="search"
				placeholder="Cari nama, metode, catatan, atau tanggal (YYYY-MM-DD)..."
				bind:value={search}
				autocorrect="off"
				autocapitalize="none"
				spellcheck="false"
				class="w-full rounded-xl border border-stone-200 bg-stone-50 pl-9 pr-3 py-2 text-xs sm:text-sm text-stone-900 focus:bg-white focus:border-teal-600 focus:outline-none"
			/>
		</div>
		<div class="flex gap-1.5 shrink-0">
			{#each [
				{ id: 'ALL', label: 'Semua' },
				{ id: 'IN', label: 'IN' },
				{ id: 'OUT', label: 'OUT' }
			] as opt}
				<button
					type="button"
					onclick={() => (typeFilter = opt.id as 'ALL' | 'IN' | 'OUT')}
					class="flex-1 sm:flex-none px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer
					{typeFilter === opt.id
						? 'bg-teal-700 text-white border-teal-700'
						: 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'}"
				>
					{opt.label}
				</button>
			{/each}
		</div>
	</search>

	<!-- Content -->
	{#if loading && !data}
		<div class="bg-white rounded-2xl border border-stone-200/80 p-8 text-center text-xs text-stone-500">
			Memuat log input...
		</div>
	{:else if tab === 'recent'}
		{#if !data || data.transactions.length === 0}
			<div class="bg-white rounded-2xl border border-stone-200/80 p-8 text-center text-xs text-stone-500">
				Belum ada data transaksi yang cocok.
			</div>
		{:else}
			<div class="bg-white rounded-2xl border border-stone-200/80 shadow-2xs divide-y divide-stone-100 overflow-hidden">
				{#each data.transactions as tx (tx.id)}
					{@const diffDate = isBackdated(tx)}
					<div class="p-4 hover:bg-stone-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div class="flex items-start gap-3 min-w-0">
							<div
								class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5
								{tx.type === 'IN' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}"
							>
								{#if tx.type === 'IN'}
									<ArrowDownLeft class="w-4 h-4" />
								{:else}
									<ArrowUpRight class="w-4 h-4" />
								{/if}
							</div>

							<div class="min-w-0 space-y-1">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="font-bold text-sm text-stone-900 truncate">
										{tx.customer_name || tx.description || (tx.type === 'IN' ? 'Pemasukan' : 'Pengeluaran')}
									</span>
									<span
										class="text-[11px] font-semibold px-2 py-0.5 rounded-md border {getChannelBadgeStyle(
											tx.channel,
											tx.type
										)}"
									>
										{tx.channel}
									</span>
									{#if tx.category && tx.type === 'OUT' && tx.channel.toUpperCase() !== 'PAYOUT'}
										<span class="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 font-medium">
											{tx.category}
										</span>
									{/if}
								</div>

								<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
									<span class="inline-flex items-center gap-1">
										<Clock class="w-3 h-3 text-stone-400" />
										Dicatat: <strong class="text-stone-700 font-semibold">{formatDateTimeId(tx.created_at)}</strong>
									</span>
									<span class="inline-flex items-center gap-1">
										<Calendar class="w-3 h-3 text-stone-400" />
										Tgl Kas: <strong class="text-stone-700 font-semibold">{formatDateShort(tx.date)}</strong>
									</span>
									{#if diffDate}
										<span
											class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-semibold"
										>
											<AlertTriangle class="w-3 h-3" />
											Beda tgl
										</span>
									{/if}
								</div>

								{#if tx.notes}
									<p class="text-[11px] text-stone-500 italic truncate">{tx.notes}</p>
								{/if}
							</div>
						</div>

						<div class="flex sm:flex-col items-center sm:items-end justify-between gap-2 pl-12 sm:pl-0 shrink-0">
							<div
								class="text-sm sm:text-base font-bold tabular-nums
								{tx.type === 'IN' ? 'text-emerald-700' : 'text-rose-600'}"
							>
								{tx.type === 'IN' ? '+' : '-'}{formatRupiah(tx.amount)}
							</div>
							<div class="flex items-center gap-1.5">
								<button
									type="button"
									onclick={() => appStore.openEditTx(tx)}
									class="px-2.5 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
								>
									<Pencil class="w-3 h-3" />
									Edit
								</button>
								<a
									href="/?month={tx.date.slice(0, 7)}"
									class="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-semibold inline-flex items-center gap-1 transition"
								>
									<ExternalLink class="w-3 h-3" />
									Buku Kas
								</a>
							</div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	{:else if !data || data.logs.length === 0}
		<div class="bg-white rounded-2xl border border-stone-200/80 p-8 text-center text-xs text-stone-500">
			Belum ada riwayat perubahan tercatat. Aktivitas tambah, ubah, dan hapus transaksi baru akan muncul di sini.
		</div>
	{:else}
		<div class="bg-white rounded-2xl border border-stone-200/80 shadow-2xs divide-y divide-stone-100 overflow-hidden">
			{#each data.logs as entry (entry.id)}
				{@const badge = actionMeta(entry.action)}
				<div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
					<div class="min-w-0 space-y-1">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="text-[11px] font-bold px-2 py-0.5 rounded-md border {badge.cls}">
								{badge.label}
							</span>
							<span class="font-bold text-sm text-stone-900 truncate">
								{entry.description || (entry.tx_type === 'IN' ? 'Pemasukan' : 'Pengeluaran')}
							</span>
							<span
								class="text-[11px] font-semibold px-2 py-0.5 rounded-md border {getChannelBadgeStyle(
									entry.channel,
									entry.tx_type
								)}"
							>
								{entry.channel}
							</span>
						</div>

						<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
							<span class="inline-flex items-center gap-1">
								<Clock class="w-3 h-3 text-stone-400" />
								{formatDateTimeId(entry.created_at)}
							</span>
							<span class="inline-flex items-center gap-1">
								<Calendar class="w-3 h-3 text-stone-400" />
								Tgl Kas: <strong class="text-stone-700 font-semibold">{formatDateShort(entry.tx_date)}</strong>
							</span>
						</div>

						{#if entry.details}
							<p class="text-[11px] text-stone-600">{entry.details}</p>
						{/if}
					</div>

					<div
						class="text-sm font-bold tabular-nums shrink-0
						{entry.tx_type === 'IN' ? 'text-emerald-700' : 'text-rose-600'}"
					>
						{entry.tx_type === 'IN' ? '+' : '-'}{formatRupiah(entry.amount)}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	{#if canLoadMore}
		<div class="flex justify-center">
			<button
				type="button"
				onclick={() => (limit = Math.min(200, limit + 50))}
				disabled={loading}
				class="px-5 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-bold text-stone-700 shadow-2xs transition cursor-pointer"
			>
				Muat Lebih Banyak
			</button>
		</div>
	{/if}
</div>
