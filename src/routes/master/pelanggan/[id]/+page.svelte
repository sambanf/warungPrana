<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { appStore } from '$lib/stores.svelte';
	import CustomerFormModal from '$lib/components/CustomerFormModal.svelte';
	import type { CustomerDetailResponse } from '$lib/types';
	import {
		MONTH_NAMES_ID,
		MONTH_SHORT_ID,
		formatDateShort,
		formatRupiah,
		getChannelBadgeStyle
	} from '$lib/format';
	import {
		ArrowLeft,
		Pencil,
		Phone,
		MessageCircle,
		MapPin,
		Home,
		CreditCard,
		StickyNote,
		CircleCheck,
		Trash2
	} from 'lucide-svelte';

	let id = $derived(Number(page.params.id));
	let year = $state('');
	let month = $state('');
	let data = $state<CustomerDetailResponse | null>(null);
	let loading = $state(true);
	let notFound = $state(false);
	let editOpen = $state(false);

	async function load() {
		loading = true;
		try {
			const params = new URLSearchParams();
			if (year) params.set('year', year);
			if (year && month) params.set('month', month);
			const res = await fetch(`/api/customers/${id}?${params}`);
			if (res.status === 404) {
				notFound = true;
				return;
			}
			if (res.ok) {
				data = await res.json();
				notFound = false;
			}
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void id;
		void year;
		void month;
		void appStore.refreshCounter;
		load();
	});

	function pickYear(y: string) {
		year = year === y ? '' : y;
		month = '';
	}

	let c = $derived(data?.customer);
	let avg = $derived(c && c.tx_count ? Math.round(c.total_amount / c.tx_count) : 0);
	let maxMonth = $derived(data ? Math.max(1, ...data.months.map((m) => m.amount)) : 1);
	let periodLabel = $derived(
		year ? (month ? `${MONTH_NAMES_ID[Number(month) - 1]} ${year}` : `Tahun ${year}`) : 'Semua waktu'
	);

	function waLink(phone: string) {
		let digits = phone.replace(/\D/g, '');
		if (digits.startsWith('0')) digits = '62' + digits.slice(1);
		return `https://wa.me/${digits}`;
	}

	async function removeCustomer() {
		if (!c) return;
		if (!confirm(`Hapus "${c.name}" dari daftar pelanggan? (Riwayat transaksi tetap aman)`)) return;
		const res = await fetch(`/api/customers/${c.id}`, { method: 'DELETE' });
		if (res.ok) {
			appStore.notify('Pelanggan dihapus dari daftar', 'info');
			await appStore.reloadMaster();
			goto('/master');
		}
	}
</script>

<div class="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
	<a href="/master" class="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900">
		<ArrowLeft class="w-4 h-4" />
		Pelanggan
	</a>

	{#if notFound}
		<div class="bg-white rounded-2xl border border-dashed border-stone-300 p-10 text-center text-sm text-stone-600">
			Pelanggan tidak ditemukan.
		</div>
	{:else if !c}
		<div class="text-center text-sm text-stone-500 py-12">Memuat...</div>
	{:else}
		<!-- Header -->
		<div class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-4">
			<div class="flex items-center gap-3.5 min-w-0 flex-1">
				<div class="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl bg-teal-700 text-white text-lg sm:text-xl font-bold flex items-center justify-center uppercase">
					{c.name.slice(0, 1)}
				</div>
				<div class="min-w-0">
					<h1 class="text-lg sm:text-xl font-bold text-stone-900 truncate">{c.name}</h1>
					<div class="flex items-center gap-1.5 mt-1 flex-wrap">
						<span class="text-[10px] font-bold px-2 py-0.5 rounded-md border {getChannelBadgeStyle(c.preferred_channel, 'IN')}">
							{c.preferred_channel}
						</span>
						{#if c.area}
							<span class="inline-flex items-center gap-1 text-[11px] text-stone-500"><MapPin class="w-3 h-3" />{c.area}</span>
						{/if}
						{#if c.first_date}
							<span class="text-[11px] text-stone-400">· Pelanggan sejak {formatDateShort(c.first_date)}</span>
						{/if}
					</div>
				</div>
			</div>
			<div class="flex items-center gap-2 flex-wrap">
				{#if c.phone}
					<a
						href={waLink(c.phone)}
						target="_blank"
						rel="noopener noreferrer"
						class="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
					>
						<MessageCircle class="w-4 h-4" /> WhatsApp
					</a>
					<a
						href="tel:{c.phone}"
						class="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center justify-center gap-1.5"
					>
						<Phone class="w-4 h-4" /> Telepon
					</a>
				{/if}
				<button
					type="button"
					onclick={() => (editOpen = true)}
					class="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
				>
					<Pencil class="w-4 h-4" /> Edit Data
				</button>
			</div>
		</div>

		<!-- Stats -->
		<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
			{#each [
				{ label: 'Total Belanja', value: c.total_amount, sub: `${c.tx_count} transaksi` },
				{ label: 'Tahun Ini', value: c.year_amount, sub: String(new Date().getFullYear()) },
				{ label: 'Bulan Ini', value: c.month_amount, sub: MONTH_NAMES_ID[new Date().getMonth()] },
				{ label: 'Rata-rata / Transaksi', value: avg, sub: c.last_date ? `Terakhir ${formatDateShort(c.last_date)}` : '—' }
			] as s}
				<div class="bg-white rounded-2xl border border-stone-200/80 p-3.5 sm:p-4 shadow-2xs min-w-0">
					<div class="text-[11px] sm:text-xs font-semibold text-stone-500">{s.label}</div>
					<div class="text-base sm:text-lg font-extrabold text-stone-900 tabular-nums truncate">{formatRupiah(s.value)}</div>
					<div class="text-[11px] text-stone-400 truncate">{s.sub}</div>
				</div>
			{/each}
		</div>

		<div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
			<!-- Profile -->
			<section class="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs space-y-3.5 lg:sticky lg:top-6">
				<h2 class="font-bold text-stone-900 text-sm">Data Pelanggan</h2>
				<dl class="space-y-3 text-sm">
					{#each [
						{ icon: Phone, label: 'No. HP / WhatsApp', value: c.phone },
						{ icon: CreditCard, label: 'Nama di Rekening / E-Wallet', value: c.account_name },
						{ icon: MapPin, label: 'Area / Kompleks', value: c.area },
						{ icon: Home, label: 'Alamat', value: c.address },
						{ icon: StickyNote, label: 'Catatan', value: c.notes }
					] as f}
						{@const Icon = f.icon}
						<div class="flex gap-3">
							<Icon class="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
							<div class="min-w-0">
								<dt class="text-[11px] font-semibold text-stone-500">{f.label}</dt>
								<dd class="text-stone-900 break-words whitespace-pre-line {f.value ? '' : 'text-stone-300 italic'}">
									{f.value || 'Belum diisi'}
								</dd>
							</div>
						</div>
					{/each}
				</dl>
				<div class="pt-3 border-t border-stone-100 flex justify-between">
					<button
						type="button"
						onclick={() => (editOpen = true)}
						class="text-xs font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
					>
						<Pencil class="w-3.5 h-3.5" /> Lengkapi data
					</button>
					<button
						type="button"
						onclick={removeCustomer}
						class="text-xs font-semibold text-stone-400 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
					>
						<Trash2 class="w-3.5 h-3.5" /> Hapus
					</button>
				</div>
			</section>

			<!-- Riwayat -->
			<section class="lg:col-span-2 bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
				<div class="p-4 sm:p-5 space-y-3 border-b border-stone-100">
					<div class="flex items-center justify-between gap-2">
						<h2 class="font-bold text-stone-900 text-sm">Riwayat Transaksi</h2>
						<span class="text-xs text-stone-500">{periodLabel}</span>
					</div>

					<!-- Year filter -->
					<div class="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1" role="group" aria-label="Filter tahun">
						<button
							type="button"
							onclick={() => pickYear('')}
							aria-pressed={!year}
							class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer
							{!year ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200/70'}"
						>
							Semua
						</button>
						{#each data?.years ?? [] as y}
							<button
								type="button"
								onclick={() => pickYear(y.year)}
								aria-pressed={year === y.year}
								class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer
								{year === y.year ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200/70'}"
							>
								{y.year}
								<span class="opacity-70 tabular-nums">· {formatRupiah(y.amount, { compact: true })}</span>
							</button>
						{/each}
					</div>

					<!-- Month filter (when a year is selected) -->
					{#if year && data && data.months.length === 12}
						<div class="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5" role="group" aria-label="Filter bulan">
							{#each data.months as m}
								{@const active = month === m.month}
								<button
									type="button"
									disabled={m.count === 0}
									onclick={() => (month = active ? '' : m.month)}
									aria-pressed={active}
									title="{MONTH_NAMES_ID[Number(m.month) - 1]}: {formatRupiah(m.amount)} ({m.count}x)"
									class="relative rounded-xl border px-1 pt-1.5 pb-1 text-center transition overflow-hidden
									{active
										? 'border-teal-600 bg-teal-50'
										: m.count === 0
											? 'border-stone-100 bg-stone-50 text-stone-300 cursor-not-allowed'
											: 'border-stone-200 hover:border-stone-300 cursor-pointer'}"
								>
									<div class="text-[11px] font-bold {active ? 'text-teal-800' : m.count ? 'text-stone-700' : ''}">
										{MONTH_SHORT_ID[Number(m.month) - 1]}
									</div>
									<div class="text-[10px] tabular-nums {m.count ? 'text-stone-500' : ''}">
										{m.count ? formatRupiah(m.amount, { compact: true }) : '–'}
									</div>
									<div class="h-1 mt-1 rounded-full bg-stone-100">
										<div class="h-full rounded-full bg-teal-500" style="width: {(m.amount / maxMonth) * 100}%"></div>
									</div>
								</button>
							{/each}
						</div>
					{/if}

					{#if data}
						<div class="flex items-center gap-2 flex-wrap text-xs">
							<span class="font-bold text-stone-900 tabular-nums">
								{data.period.count} transaksi · {formatRupiah(data.period.amount)}
							</span>
							{#each data.period.by_channel as ch}
								<span class="px-2 py-0.5 rounded-md border text-[10px] font-bold {getChannelBadgeStyle(ch.label, 'IN')}">
									{ch.label} {formatRupiah(ch.amount, { compact: true })}
								</span>
							{/each}
						</div>
					{/if}
				</div>

				<div class="{loading ? 'opacity-60' : ''}">
					{#if data && data.transactions.length === 0}
						<p class="text-xs text-stone-400 text-center py-10">Belum ada transaksi di periode ini</p>
					{:else if data}
						<ul class="divide-y divide-stone-100 max-h-[70vh] overflow-y-auto">
							{#each data.transactions as tx (tx.id)}
								<li>
									<button
										type="button"
										onclick={() => appStore.openEditTx(tx)}
										class="w-full text-left px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-stone-50 cursor-pointer"
									>
										<div class="min-w-0">
											<div class="text-xs font-semibold text-stone-800">{formatDateShort(tx.date)}</div>
											<div class="flex items-center gap-1.5 mt-0.5 min-w-0">
												<span class="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md border {getChannelBadgeStyle(tx.channel, 'IN')}">
													{tx.channel}
												</span>
												{#if tx.notes}
													<span class="text-[11px] text-stone-400 truncate">{tx.notes}</span>
												{/if}
											</div>
										</div>
										<div class="text-right shrink-0">
											<div class="text-sm font-bold text-emerald-700 tabular-nums">{formatRupiah(tx.amount)}</div>
											{#if tx.checked_at}
												<div class="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-700">
													<CircleCheck class="w-3 h-3" /> Dicek
												</div>
											{/if}
										</div>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</section>
		</div>
	{/if}
</div>

{#if editOpen && c}
	<CustomerFormModal customer={c} onclose={() => (editOpen = false)} />
{/if}
