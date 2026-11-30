<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import type { ReportResponse } from '$lib/types';
	import type { ChartConfiguration } from 'chart.js';
	import ChartCanvas from '$lib/components/ChartCanvas.svelte';
	import {
		MONTH_NAMES_ID,
		MONTH_SHORT_ID,
		formatMonthLabel,
		formatRupiah,
		getChannelBadgeStyle,
		getCurrentMonthStr
	} from '$lib/format';
	import {
		ChevronLeft,
		ChevronRight,
		Download,
		TrendingUp,
		ArrowDownLeft,
		ArrowUpRight,
		Trophy,
		ExternalLink
	} from 'lucide-svelte';

	const nowMonth = getCurrentMonthStr();
	let year = $state(Number(nowMonth.slice(0, 4)));
	let focusMonthNum = $state(Number(nowMonth.slice(5, 7)));
	let scope = $state<'month' | 'year'>('month');

	let report = $state<ReportResponse | null>(null);
	let loading = $state(true);

	let focusMonth = $derived(`${year}-${String(focusMonthNum).padStart(2, '0')}`);

	async function loadReport() {
		loading = true;
		try {
			const res = await fetch(`/api/reports?year=${year}&month=${focusMonth}`);
			if (res.ok) report = await res.json();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void year;
		void focusMonth;
		void appStore.refreshCounter;
		loadReport();
	});

	const PALETTE = [
		'#0f766e',
		'#0284c7',
		'#f59e0b',
		'#e11d48',
		'#7c3aed',
		'#059669',
		'#ea580c',
		'#64748b'
	];

	let monthlyChartConfig = $derived.by<ChartConfiguration>(() => {
		const months = report?.yearly_months || [];
		return {
			type: 'bar',
			data: {
				labels: MONTH_SHORT_ID,
				datasets: [
					{
						type: 'bar',
						label: 'Pemasukan (IN)',
						data: months.map((m) => m.total_in),
						backgroundColor: '#10b981',
						borderRadius: 6,
						maxBarThickness: 24
					},
					{
						type: 'bar',
						label: 'Pengeluaran (OUT)',
						data: months.map((m) => m.total_out),
						backgroundColor: '#f43f5e',
						borderRadius: 6,
						maxBarThickness: 24
					}
				]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				interaction: { mode: 'index', intersect: false },
				plugins: {
					legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 12 } } },
					tooltip: {
						callbacks: {
							label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(Number(ctx.raw || 0))}`
						}
					}
				},
				scales: {
					x: { grid: { display: false } },
					y: {
						beginAtZero: true,
						ticks: {
							callback: (v) => formatRupiah(Number(v), { compact: true })
						}
					}
				}
			}
		};
	});

	let dailyChartConfig = $derived.by<ChartConfiguration>(() => {
		const days = report?.daily_cashflow || [];
		return {
			type: 'bar',
			data: {
				labels: days.map((d) => String(d.day)),
				datasets: [
					{
						label: 'Masuk (IN)',
						data: days.map((d) => d.total_in),
						backgroundColor: '#059669',
						borderRadius: 4
					},
					{
						label: 'Keluar (OUT)',
						data: days.map((d) => d.total_out),
						backgroundColor: '#e11d48',
						borderRadius: 4
					}
				]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				interaction: { mode: 'index', intersect: false },
				plugins: {
					legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
					tooltip: {
						callbacks: {
							title: (items) => `Tgl ${items[0]?.label} ${formatMonthLabel(focusMonth)}`,
							label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(Number(ctx.raw || 0))}`
						}
					}
				},
				scales: {
					x: { grid: { display: false } },
					y: {
						beginAtZero: true,
						ticks: {
							callback: (v) => formatRupiah(Number(v), { compact: true })
						}
					}
				}
			}
		};
	});

	let activeInBreakdown = $derived(
		scope === 'month' ? report?.month_in_by_channel || [] : report?.year_in_by_channel || []
	);
	let activeOutBreakdown = $derived(
		scope === 'month' ? report?.month_out_by_category || [] : report?.year_out_by_category || []
	);
	let activeTopCustomers = $derived(
		scope === 'month' ? report?.top_customers_month || [] : report?.top_customers_year || []
	);

	let inTotal = $derived(activeInBreakdown.reduce((acc, i) => acc + i.amount, 0));
	let outTotal = $derived(activeOutBreakdown.reduce((acc, i) => acc + i.amount, 0));

	let inDonutConfig = $derived.by<ChartConfiguration>(() => ({
		type: 'doughnut',
		data: {
			labels: activeInBreakdown.map((i) => i.label),
			datasets: [
				{
					data: activeInBreakdown.map((i) => i.amount),
					backgroundColor: activeInBreakdown.map((i, idx) => {
						const u = i.label.toUpperCase();
						if (u === 'BCA') return '#2563eb';
						if (u === 'DANA') return '#0ea5e9';
						if (u === 'QRIS') return '#7c3aed';
						if (u === 'TUNAI') return '#10b981';
						return PALETTE[idx % PALETTE.length];
					}),
					borderWidth: 2,
					borderColor: '#ffffff'
				}
			]
		},
		options: {
			responsive: true,
			maintainAspectRatio: false,
			cutout: '64%',
			plugins: {
				legend: { display: false },
				tooltip: {
					callbacks: {
						label: (ctx) => `${ctx.label}: ${formatRupiah(Number(ctx.raw || 0))}`
					}
				}
			}
		}
	}));

	let outDonutConfig = $derived.by<ChartConfiguration>(() => ({
		type: 'doughnut',
		data: {
			labels: activeOutBreakdown.map((i) => i.label),
			datasets: [
				{
					data: activeOutBreakdown.map((i) => i.amount),
					backgroundColor: activeOutBreakdown.map((i, idx) =>
						i.label.startsWith('PAYOUT') ? '#f59e0b' : PALETTE[(idx + 3) % PALETTE.length]
					),
					borderWidth: 2,
					borderColor: '#ffffff'
				}
			]
		},
		options: {
			responsive: true,
			maintainAspectRatio: false,
			cutout: '64%',
			plugins: {
				legend: { display: false },
				tooltip: {
					callbacks: {
						label: (ctx) => `${ctx.label}: ${formatRupiah(Number(ctx.raw || 0))}`
					}
				}
			}
		}
	}));
</script>

<div class="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h1 class="text-xl font-bold text-stone-900">Laporan & Grafik</h1>
			<p class="text-xs text-stone-500">Analisis pemasukan, payout, belanja barang & tren bulanan</p>
		</div>

		<div class="flex items-center gap-2 flex-wrap">
			<div class="flex items-center bg-white rounded-2xl border border-stone-200 p-1 shadow-2xs">
				<button
					type="button"
					onclick={() => (year -= 1)}
					class="w-8 h-8 rounded-xl hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
				>
					<ChevronLeft class="w-4 h-4" />
				</button>
				<span class="px-3 text-sm font-bold text-stone-900 tabular-nums">{year}</span>
				<button
					type="button"
					onclick={() => (year += 1)}
					class="w-8 h-8 rounded-xl hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
				>
					<ChevronRight class="w-4 h-4" />
				</button>
			</div>

			<a
				download
				href="/api/export/excel?type=year&year={year}"
				class="px-3.5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-xs transition"
			>
				<Download class="w-4 h-4" />
				Export Tahunan {year}
			</a>
		</div>
	</div>

	<!-- Annual KPI Strip -->
	{#if report}
		<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
			<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
				<div class="flex items-center justify-between mb-1">
					<span class="text-xs font-semibold text-stone-500">Pemasukan {year}</span>
					<ArrowDownLeft class="w-4 h-4 text-emerald-600" />
				</div>
				<div class="text-base sm:text-xl font-bold text-emerald-700 tabular-nums">
					{formatRupiah(report.year_totals.total_in)}
				</div>
				<p class="text-[11px] text-stone-400 mt-1">{report.year_totals.tx_count} total transaksi</p>
			</div>

			<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
				<div class="flex items-center justify-between mb-1">
					<span class="text-xs font-semibold text-stone-500">Pengeluaran {year}</span>
					<ArrowUpRight class="w-4 h-4 text-rose-600" />
				</div>
				<div class="text-base sm:text-xl font-bold text-rose-700 tabular-nums">
					{formatRupiah(report.year_totals.total_out)}
				</div>
				<p class="text-[11px] text-stone-400 mt-1">
					Payout {formatRupiah(report.year_totals.out_payout, { compact: true })} · Barang {formatRupiah(report.year_totals.out_barang, { compact: true })}
				</p>
			</div>

			<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
				<div class="flex items-center justify-between mb-1">
					<span class="text-xs font-semibold text-stone-500">Selisih Bersih {year}</span>
					<TrendingUp class="w-4 h-4 text-teal-600" />
				</div>
				<div
					class="text-base sm:text-xl font-bold tabular-nums
					{report.year_totals.net >= 0 ? 'text-teal-700' : 'text-rose-700'}"
				>
					{formatRupiah(report.year_totals.net, { showSign: true })}
				</div>
				<p class="text-[11px] text-stone-400 mt-1">Total IN dikurangi Total OUT</p>
			</div>

			<div class="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs">
				<div class="flex items-center justify-between mb-1">
					<span class="text-xs font-semibold text-stone-500">Saldo Akhir {year}</span>
				</div>
				<div
					class="text-base sm:text-xl font-extrabold tabular-nums
					{report.year_totals.closing_balance < 0 ? 'text-rose-700' : 'text-stone-900'}"
				>
					{formatRupiah(report.year_totals.closing_balance)}
				</div>
				<p class="text-[11px] text-stone-400 mt-1">
					Saldo awal tahun: {formatRupiah(report.year_totals.opening_balance, { compact: true })}
				</p>
			</div>
		</div>
	{/if}

	<!-- Charts Row: Monthly Trend & Daily Cashflow -->
	<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
		<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
			<div class="flex items-center justify-between mb-3">
				<div>
					<h2 class="text-sm font-bold text-stone-900">Tren Bulanan {year}</h2>
					<p class="text-xs text-stone-500">Perbandingan Pemasukan vs Pengeluaran Jan–Des</p>
				</div>
			</div>
			{#if report}
				<ChartCanvas config={monthlyChartConfig} heightClass="h-64" />
			{:else if loading}
				<div class="h-64 flex items-center justify-center text-xs text-stone-400">Memuat grafik...</div>
			{/if}
		</div>

		<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
			<div class="flex items-center justify-between gap-2 mb-3">
				<div>
					<h2 class="text-sm font-bold text-stone-900">Arus Kas Harian</h2>
					<p class="text-xs text-stone-500">Pemasukan & pengeluaran per tanggal</p>
				</div>
				<select
					bind:value={focusMonthNum}
					class="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none"
				>
					{#each MONTH_NAMES_ID as mName, idx}
						<option value={idx + 1}>{mName} {year}</option>
					{/each}
				</select>
			</div>
			{#if report}
				<ChartCanvas config={dailyChartConfig} heightClass="h-64" />
			{:else if loading}
				<div class="h-64 flex items-center justify-center text-xs text-stone-400">Memuat grafik...</div>
			{/if}
		</div>
	</div>

	<!-- Scope Switcher for Breakdown & Top Customers -->
	<div class="flex items-center justify-between">
		<h2 class="text-sm font-bold text-stone-800">
			Komposisi & Pelanggan Teratas ({scope === 'month' ? formatMonthLabel(focusMonth) : `Tahun ${year}`})
		</h2>
		<div class="inline-flex bg-stone-200/70 p-1 rounded-xl">
			<button
				type="button"
				onclick={() => (scope = 'month')}
				class="px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer
				{scope === 'month' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'}"
			>
				Bulan Ini
			</button>
			<button
				type="button"
				onclick={() => (scope = 'year')}
				class="px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer
				{scope === 'year' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'}"
			>
				Setahun {year}
			</button>
		</div>
	</div>

	<!-- Breakdown Cards -->
	<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
		<!-- Pemasukan per Metode -->
		<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
			<h3 class="text-sm font-bold text-stone-900 mb-3">Pemasukan per Metode (BCA / DANA / dll)</h3>
			{#if activeInBreakdown.length === 0}
				<p class="text-xs text-stone-400 py-8 text-center">Belum ada data pemasukan pada periode ini</p>
			{:else}
				<div class="grid grid-cols-1 sm:grid-cols-5 gap-4 items-center">
					<div class="sm:col-span-2">
						<ChartCanvas config={inDonutConfig} heightClass="h-44" />
					</div>
					<div class="sm:col-span-3 space-y-2.5">
						{#each activeInBreakdown as item}
							{@const pct = inTotal > 0 ? Math.round((item.amount / inTotal) * 100) : 0}
							<div>
								<div class="flex items-center justify-between text-xs mb-1">
									<span class="font-bold text-stone-800">{item.label} <span class="font-normal text-stone-400">({item.count}x)</span></span>
									<span class="font-bold tabular-nums text-stone-900">
										{formatRupiah(item.amount)} <span class="text-stone-400 font-medium">({pct}%)</span>
									</span>
								</div>
								<div class="h-2 rounded-full bg-stone-100 overflow-hidden">
									<div
										class="h-full rounded-full {item.label.toUpperCase() === 'BCA'
											? 'bg-blue-600'
											: item.label.toUpperCase() === 'DANA'
												? 'bg-sky-500'
												: 'bg-teal-600'}"
										style="width: {pct}%"
									></div>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		<!-- Pengeluaran per Kategori -->
		<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
			<h3 class="text-sm font-bold text-stone-900 mb-3">Pengeluaran: Payout vs Belanja Barang</h3>
			{#if activeOutBreakdown.length === 0}
				<p class="text-xs text-stone-400 py-8 text-center">Belum ada data pengeluaran pada periode ini</p>
			{:else}
				<div class="grid grid-cols-1 sm:grid-cols-5 gap-4 items-center">
					<div class="sm:col-span-2">
						<ChartCanvas config={outDonutConfig} heightClass="h-44" />
					</div>
					<div class="sm:col-span-3 space-y-2.5 max-h-52 overflow-y-auto pr-1">
						{#each activeOutBreakdown as item}
							{@const pct = outTotal > 0 ? Math.round((item.amount / outTotal) * 100) : 0}
							<div>
								<div class="flex items-center justify-between text-xs mb-1">
									<span class="font-bold text-stone-800 truncate pr-2">{item.label} <span class="font-normal text-stone-400">({item.count}x)</span></span>
									<span class="font-bold tabular-nums text-stone-900 shrink-0">
										{formatRupiah(item.amount)} <span class="text-stone-400 font-medium">({pct}%)</span>
									</span>
								</div>
								<div class="h-2 rounded-full bg-stone-100 overflow-hidden">
									<div
										class="h-full rounded-full {item.label.startsWith('PAYOUT')
											? 'bg-amber-500'
											: 'bg-rose-500'}"
										style="width: {pct}%"
									></div>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</div>

	<!-- Top Customers -->
	<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
		<div class="flex items-center gap-2 mb-3">
			<Trophy class="w-4 h-4 text-amber-500" />
			<h3 class="text-sm font-bold text-stone-900">Pelanggan Teratas</h3>
		</div>
		{#if activeTopCustomers.length === 0}
			<p class="text-xs text-stone-400 py-6 text-center">Belum ada transaksi pelanggan pada periode ini</p>
		{:else}
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
				{#each activeTopCustomers as cust, idx}
					<div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-stone-50 border border-stone-100">
						<div class="flex items-center gap-2.5 min-w-0">
							<span class="w-6 h-6 rounded-lg bg-white border border-stone-200 text-xs font-bold text-stone-600 flex items-center justify-center shrink-0">
								{idx + 1}
							</span>
							<div class="min-w-0">
								<div class="text-sm font-semibold text-stone-900 truncate">{cust.name}</div>
								<div class="flex items-center gap-1.5 mt-0.5">
									<span class="text-[10px] font-bold px-1.5 py-0.2 rounded border {getChannelBadgeStyle(cust.preferred_channel, 'IN')}">
										{cust.preferred_channel}
									</span>
									<span class="text-[11px] text-stone-400">{cust.tx_count} transaksi</span>
								</div>
							</div>
						</div>
						<div class="text-sm font-bold text-emerald-700 tabular-nums shrink-0">
							{formatRupiah(cust.total_amount)}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Annual 12-Month Recap Table -->
	{#if report}
		<div class="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
			<div class="px-4 sm:px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
				<h3 class="text-sm font-bold text-stone-900">Rekap 12 Bulan — Tahun {year}</h3>
				<span class="text-[11px] text-stone-400">Klik bulan untuk buka Buku Kas</span>
			</div>
			<div class="overflow-x-auto">
				<table class="w-full text-xs sm:text-sm">
					<thead>
						<tr class="bg-stone-50 border-b border-stone-200/80 text-[11px] font-bold text-stone-500 uppercase">
							<th class="py-2.5 px-4 text-left">Bulan</th>
							<th class="py-2.5 px-3 text-right">Saldo Awal</th>
							<th class="py-2.5 px-3 text-right">Total IN</th>
							<th class="py-2.5 px-3 text-right">Total OUT</th>
							<th class="py-2.5 px-3 text-right hidden md:table-cell">Payout</th>
							<th class="py-2.5 px-3 text-right hidden md:table-cell">Barang</th>
							<th class="py-2.5 px-4 text-right">Saldo Akhir</th>
							<th class="py-2.5 px-3 text-center">Tx</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-stone-100">
						{#each report.yearly_months as row (row.month)}
							<tr class="hover:bg-teal-50/40 transition">
								<td class="py-2.5 px-4 font-semibold text-stone-900 whitespace-nowrap">
									<a
										href="/?month={row.month}"
										class="inline-flex items-center gap-1 hover:text-teal-700"
									>
										{MONTH_NAMES_ID[row.month_num - 1]}
										<ExternalLink class="w-3 h-3 text-stone-300" />
									</a>
								</td>
								<td class="py-2.5 px-3 text-right tabular-nums text-stone-600 whitespace-nowrap">
									{formatRupiah(row.opening_balance)}
								</td>
								<td class="py-2.5 px-3 text-right tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
									{row.total_in > 0 ? formatRupiah(row.total_in) : '—'}
								</td>
								<td class="py-2.5 px-3 text-right tabular-nums font-semibold text-rose-700 whitespace-nowrap">
									{row.total_out > 0 ? formatRupiah(row.total_out) : '—'}
								</td>
								<td class="py-2.5 px-3 text-right tabular-nums text-amber-800 hidden md:table-cell whitespace-nowrap">
									{row.out_payout > 0 ? formatRupiah(row.out_payout) : '—'}
								</td>
								<td class="py-2.5 px-3 text-right tabular-nums text-rose-600 hidden md:table-cell whitespace-nowrap">
									{row.out_barang > 0 ? formatRupiah(row.out_barang) : '—'}
								</td>
								<td
									class="py-2.5 px-4 text-right tabular-nums font-bold whitespace-nowrap
									{row.closing_balance < 0 ? 'text-rose-700' : 'text-stone-900'}"
								>
									{formatRupiah(row.closing_balance)}
								</td>
								<td class="py-2.5 px-3 text-center text-stone-500 tabular-nums">
									{row.tx_count}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}
</div>
