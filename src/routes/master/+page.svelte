<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import CustomerFormModal from '$lib/components/CustomerFormModal.svelte';
	import type { CatalogItemWithStats, CustomerWithStats } from '$lib/types';
	import {
		formatDateShort,
		formatInputNumber,
		formatRupiah,
		getChannelBadgeStyle,
		parseRupiahInput
	} from '$lib/format';
	import {
		Users,
		Package,
		Search,
		Plus,
		GitMerge,
		Pencil,
		Trash2,
		X,
		ChevronRight,
		ArrowUpDown,
		MapPin,
		Phone
	} from 'lucide-svelte';

	let activeTab = $state<'customers' | 'items'>('customers');
	let search = $state('');

	// Add/Edit Customer Modal
	let custModalOpen = $state(false);
	let editingCust = $state<CustomerWithStats | null>(null);

	type SortKey = 'total' | 'year' | 'month' | 'recent' | 'name';
	const SORT_OPTIONS: { value: SortKey; label: string }[] = [
		{ value: 'total', label: 'Belanja terbanyak (semua)' },
		{ value: 'year', label: 'Belanja terbanyak tahun ini' },
		{ value: 'month', label: 'Belanja terbanyak bulan ini' },
		{ value: 'recent', label: 'Transaksi terakhir' },
		{ value: 'name', label: 'Nama (A–Z)' }
	];
	const SORT_STORAGE_KEY = 'wp_customer_sort';
	let sortBy = $state<SortKey>('total');
	$effect(() => {
		try {
			const saved = localStorage.getItem(SORT_STORAGE_KEY) as SortKey | null;
			if (saved && SORT_OPTIONS.some((o) => o.value === saved)) sortBy = saved;
		} catch {
			// storage unavailable
		}
	});
	function setSort(v: SortKey) {
		sortBy = v;
		try {
			localStorage.setItem(SORT_STORAGE_KEY, v);
		} catch {
			// storage unavailable
		}
	}

	function metric(c: CustomerWithStats): { label: string; amount: number } {
		if (sortBy === 'year') return { label: 'Tahun ini', amount: c.year_amount };
		if (sortBy === 'month') return { label: 'Bulan ini', amount: c.month_amount };
		return { label: 'Total', amount: c.total_amount };
	}

	// Merge Customer Modal
	let mergeModalOpen = $state(false);
	let mergeSourceId = $state<number>(0);
	let mergeTargetId = $state<number>(0);

	// Add/Edit Item Modal
	let itemModalOpen = $state(false);
	let editingItem = $state<CatalogItemWithStats | null>(null);
	let itemName = $state('');
	let itemCategory = $state('Plastik & Kemasan');
	let itemPrice = $state('');

	let busy = $state(false);

	let filteredCustomers = $derived.by(() => {
		const q = search.trim().toLowerCase();
		const list = q
			? appStore.customers.filter((c) =>
					[c.name, c.preferred_channel, c.area, c.account_name, c.phone]
						.join(' ')
						.toLowerCase()
						.includes(q)
				)
			: [...appStore.customers];
		const byName = (a: CustomerWithStats, b: CustomerWithStats) =>
			a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
		const sorters: Record<SortKey, (a: CustomerWithStats, b: CustomerWithStats) => number> = {
			total: (a, b) => b.total_amount - a.total_amount || byName(a, b),
			year: (a, b) => b.year_amount - a.year_amount || b.total_amount - a.total_amount || byName(a, b),
			month: (a, b) => b.month_amount - a.month_amount || b.total_amount - a.total_amount || byName(a, b),
			recent: (a, b) => (b.last_date || '').localeCompare(a.last_date || '') || byName(a, b),
			name: byName
		};
		return list.sort(sorters[sortBy]);
	});

	let filteredItems = $derived.by(() => {
		const q = search.trim().toLowerCase();
		if (!q) return appStore.items;
		return appStore.items.filter(
			(i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
		);
	});

	function openAddCustomer() {
		editingCust = null;
		custModalOpen = true;
	}

	function openEditCustomer(c: CustomerWithStats) {
		editingCust = c;
		custModalOpen = true;
	}

	async function removeCustomer(c: CustomerWithStats) {
		if (!confirm(`Hapus "${c.name}" dari daftar autocomplete? (Riwayat transaksi tetap aman)`)) return;
		const res = await fetch(`/api/customers/${c.id}`, { method: 'DELETE' });
		if (res.ok) {
			appStore.notify('Pelanggan dihapus dari daftar', 'info');
			await appStore.reloadMaster();
		}
	}

	async function runMerge() {
		if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) {
			appStore.notify('Pilih dua pelanggan yang berbeda', 'error');
			return;
		}
		busy = true;
		try {
			const res = await fetch('/api/customers/merge', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ source_id: mergeSourceId, target_id: mergeTargetId })
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal menggabungkan', 'error');
				return;
			}
			appStore.notify(`Berhasil digabung (${data.updatedTransactions} transaksi diperbarui)`);
			mergeModalOpen = false;
			mergeSourceId = 0;
			mergeTargetId = 0;
			await appStore.reloadMaster();
			appStore.triggerRefresh();
		} finally {
			busy = false;
		}
	}

	function openAddItem() {
		editingItem = null;
		itemName = '';
		itemCategory = appStore.settings.expense_categories[0] || 'Lainnya';
		itemPrice = '';
		itemModalOpen = true;
	}

	function openEditItem(it: CatalogItemWithStats) {
		editingItem = it;
		itemName = it.name;
		itemCategory = it.category || 'Lainnya';
		itemPrice = it.last_price ? formatInputNumber(String(it.last_price)) : '';
		itemModalOpen = true;
	}

	async function saveItem() {
		if (!itemName.trim()) return;
		busy = true;
		try {
			const url = editingItem ? `/api/items/${editingItem.id}` : '/api/items';
			const res = await fetch(url, {
				method: editingItem ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: itemName.trim(),
					category: itemCategory,
					last_price: parseRupiahInput(itemPrice)
				})
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal menyimpan barang', 'error');
				return;
			}
			appStore.notify(editingItem ? 'Barang diperbarui' : 'Barang ditambahkan');
			itemModalOpen = false;
			await appStore.reloadMaster();
		} finally {
			busy = false;
		}
	}

	async function removeItem(it: CatalogItemWithStats) {
		if (!confirm(`Hapus "${it.name}" dari katalog autocomplete?`)) return;
		const res = await fetch(`/api/items/${it.id}`, { method: 'DELETE' });
		if (res.ok) {
			appStore.notify('Barang dihapus dari katalog', 'info');
			await appStore.reloadMaster();
		}
	}
</script>

<div class="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h1 class="text-xl font-bold text-stone-900">Pelanggan & Katalog Barang</h1>
			<p class="text-xs text-stone-500">
				Otomatis terisi dari transaksi harian untuk autocomplete cepat & bebas typo
			</p>
		</div>

		<div class="inline-flex bg-stone-200/70 p-1 rounded-2xl self-start">
			<button
				type="button"
				onclick={() => {
					activeTab = 'customers';
					search = '';
				}}
				class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer
				{activeTab === 'customers' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'}"
			>
				<Users class="w-4 h-4" />
				Pelanggan ({appStore.customers.length})
			</button>
			<button
				type="button"
				onclick={() => {
					activeTab = 'items';
					search = '';
				}}
				class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer
				{activeTab === 'items' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'}"
			>
				<Package class="w-4 h-4" />
				Barang ({appStore.items.length})
			</button>
		</div>
	</div>

	<!-- Toolbar -->
	<div class="flex flex-col sm:flex-row gap-2.5">
		<div class="relative flex-1">
			<Search class="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
			<input
				type="search"
				placeholder={activeTab === 'customers' ? 'Cari nama pelanggan...' : 'Cari nama barang atau kategori...'}
				bind:value={search}
				class="w-full rounded-xl bg-white border border-stone-200 pl-10 pr-4 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
			/>
		</div>

		{#if activeTab === 'customers'}
			<div class="relative sm:w-64">
				<ArrowUpDown class="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
				<label for="cust-sort" class="sr-only">Urutkan pelanggan</label>
				<select
					id="cust-sort"
					value={sortBy}
					onchange={(e) => setSort(e.currentTarget.value as SortKey)}
					class="w-full appearance-none rounded-xl bg-white border border-stone-200 pl-10 pr-8 py-2.5 text-sm font-semibold text-stone-800 focus:border-teal-600 focus:outline-none cursor-pointer"
				>
					{#each SORT_OPTIONS as o}
						<option value={o.value}>{o.label}</option>
					{/each}
				</select>
				<ChevronRight class="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 rotate-90 pointer-events-none" />
			</div>
			<div class="flex gap-2">
				{#if appStore.customers.length >= 2}
					<button
						type="button"
						onclick={() => (mergeModalOpen = true)}
						class="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
					>
						<GitMerge class="w-4 h-4 text-amber-600" />
						Gabung Duplikat
					</button>
				{/if}
				<button
					type="button"
					onclick={openAddCustomer}
					class="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
				>
					<Plus class="w-4 h-4" />
					Tambah Pelanggan
				</button>
			</div>
		{:else}
			<button
				type="button"
				onclick={openAddItem}
				class="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
			>
				<Plus class="w-4 h-4" />
				Tambah Barang
			</button>
		{/if}
	</div>

	<!-- Tab Content -->
	{#if activeTab === 'customers'}
		{#if filteredCustomers.length === 0}
			<div class="bg-white rounded-3xl border border-dashed border-stone-300 p-10 text-center space-y-2">
				<Users class="w-8 h-8 text-stone-300 mx-auto" />
				<p class="text-sm font-bold text-stone-700">Belum ada data pelanggan</p>
				<p class="text-xs text-stone-500">
					Setiap kali kamu mencatat transfer masuk (BCA/DANA), nama pelanggan akan tersimpan otomatis di sini.
				</p>
			</div>
		{:else}
			<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
				{#each filteredCustomers as c, i (c.id)}
					{@const m = metric(c)}
					<div class="bg-white rounded-2xl border border-stone-200/80 shadow-2xs flex flex-col hover:border-teal-300 transition">
						<a href="/master/pelanggan/{c.id}" class="p-4 flex items-start justify-between gap-3 flex-1">
							<div class="min-w-0 flex gap-3">
								{#if sortBy !== 'name' && sortBy !== 'recent'}
									<span class="w-6 shrink-0 text-xs font-bold text-stone-400 tabular-nums pt-0.5">#{i + 1}</span>
								{/if}
								<div class="min-w-0">
									<h3 class="font-bold text-stone-900 truncate">{c.name}</h3>
									<div class="flex items-center gap-1.5 mt-1 flex-wrap">
										<span class="text-[10px] font-bold px-2 py-0.5 rounded-md border {getChannelBadgeStyle(c.preferred_channel, 'IN')}">
											{c.preferred_channel}
										</span>
										<span class="text-[11px] text-stone-400">{c.tx_count} transaksi</span>
									</div>
									{#if c.area || c.phone}
										<div class="flex items-center gap-2.5 mt-1.5 text-[11px] text-stone-500 min-w-0">
											{#if c.area}
												<span class="inline-flex items-center gap-1 truncate"><MapPin class="w-3 h-3 shrink-0" />{c.area}</span>
											{/if}
											{#if c.phone}
												<span class="inline-flex items-center gap-1 shrink-0"><Phone class="w-3 h-3" />{c.phone}</span>
											{/if}
										</div>
									{/if}
								</div>
							</div>
							<div class="text-right shrink-0">
								<div class="text-[10px] text-stone-400">{m.label}</div>
								<div class="text-sm font-bold tabular-nums {m.amount > 0 ? 'text-emerald-700' : 'text-stone-400'}">
									{formatRupiah(m.amount)}
								</div>
								{#if c.last_date}
									<div class="text-[10px] mt-0.5 {sortBy === 'recent' ? 'text-teal-700 font-semibold' : 'text-stone-400'}">
										Terakhir {formatDateShort(c.last_date)}
									</div>
								{/if}
							</div>
						</a>

						<div class="px-4 py-2 border-t border-stone-100 flex items-center justify-between">
							<a
								href="/master/pelanggan/{c.id}"
								class="text-xs font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-0.5"
							>
								Detail & Riwayat
								<ChevronRight class="w-3.5 h-3.5" />
							</a>
							<div class="flex items-center gap-1">
								<button
									type="button"
									onclick={() => openEditCustomer(c)}
									aria-label="Edit pelanggan"
									class="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
								>
									<Pencil class="w-3.5 h-3.5" />
								</button>
								<button
									type="button"
									onclick={() => removeCustomer(c)}
									aria-label="Hapus pelanggan"
									class="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
								>
									<Trash2 class="w-3.5 h-3.5" />
								</button>
							</div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	{:else}
		{#if filteredItems.length === 0}
			<div class="bg-white rounded-3xl border border-dashed border-stone-300 p-10 text-center space-y-2">
				<Package class="w-8 h-8 text-stone-300 mx-auto" />
				<p class="text-sm font-bold text-stone-700">Belum ada katalog barang</p>
				<p class="text-xs text-stone-500">
					Setiap pengeluaran "Belanja Barang" otomatis tersimpan di sini lengkap dengan kategori dan harga terakhir.
				</p>
			</div>
		{:else}
			<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
				{#each filteredItems as it (it.id)}
					<div class="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<h3 class="font-bold text-stone-900 truncate">{it.name}</h3>
								<span class="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 mt-1">
									{it.category}
								</span>
							</div>
							<div class="text-right shrink-0">
								<div class="text-sm font-bold text-stone-900 tabular-nums">
									{it.last_price > 0 ? formatRupiah(it.last_price) : '—'}
								</div>
								<div class="text-[10px] text-stone-400">Harga terakhir</div>
							</div>
						</div>

						<div class="pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
							<span>Dibeli {it.tx_count}x · Total {formatRupiah(it.total_spent, { compact: true })}</span>
							<div class="flex items-center gap-1">
								<button
									type="button"
									onclick={() => openEditItem(it)}
									class="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
								>
									<Pencil class="w-3.5 h-3.5" />
								</button>
								<button
									type="button"
									onclick={() => removeItem(it)}
									class="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
								>
									<Trash2 class="w-3.5 h-3.5" />
								</button>
							</div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<!-- Add/Edit Customer Modal -->
{#if custModalOpen}
	<CustomerFormModal customer={editingCust} onclose={() => (custModalOpen = false)} />
{/if}

<!-- Merge Customers Modal -->
{#if mergeModalOpen}
	<div class="fixed inset-0 z-50 bg-stone-950/45 flex items-center justify-center p-4">
		<div class="bg-white rounded-3xl w-full max-w-md p-5 shadow-xl border border-stone-200 space-y-4">
			<div class="flex items-center justify-between">
				<h2 class="font-bold text-stone-900">Gabungkan Nama Duplikat</h2>
				<button type="button" onclick={() => (mergeModalOpen = false)} class="p-1.5 rounded-full hover:bg-stone-100 cursor-pointer">
					<X class="w-4 h-4" />
				</button>
			</div>
			<p class="text-xs text-stone-500">
				Semua transaksi dari nama lama/typo akan dipindahkan ke nama utama agar laporan pelanggan tetap rapi.
			</p>
			<div class="space-y-3">
				<div>
					<label for="m-src" class="block text-xs font-semibold text-stone-600 mb-1">Nama Lama / Typo (akan dihapus)</label>
					<select id="m-src" bind:value={mergeSourceId} class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm">
						<option value={0}>— Pilih pelanggan —</option>
						{#each appStore.customers as c}
							<option value={c.id}>{c.name} ({c.tx_count}x)</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="m-dst" class="block text-xs font-semibold text-stone-600 mb-1">Gabungkan Ke Nama Utama</label>
					<select id="m-dst" bind:value={mergeTargetId} class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm">
						<option value={0}>— Pilih pelanggan tujuan —</option>
						{#each appStore.customers as c}
							<option value={c.id}>{c.name} ({c.tx_count}x)</option>
						{/each}
					</select>
				</div>
				<button
					type="button"
					disabled={busy || !mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
					onclick={runMerge}
					class="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-stone-200 disabled:text-stone-400 text-white font-bold text-sm cursor-pointer"
				>
					{busy ? 'Menggabungkan...' : 'Gabungkan Sekarang'}
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- Add/Edit Item Modal -->
{#if itemModalOpen}
	<div class="fixed inset-0 z-50 bg-stone-950/45 flex items-center justify-center p-4">
		<div class="bg-white rounded-3xl w-full max-w-md p-5 shadow-xl border border-stone-200 space-y-4">
			<div class="flex items-center justify-between">
				<h2 class="font-bold text-stone-900">
					{editingItem ? 'Edit Barang' : 'Tambah Barang'}
				</h2>
				<button type="button" onclick={() => (itemModalOpen = false)} class="p-1.5 rounded-full hover:bg-stone-100 cursor-pointer">
					<X class="w-4 h-4" />
				</button>
			</div>

			<form onsubmit={(e) => { e.preventDefault(); saveItem(); }} class="space-y-3.5">
				<div>
					<label for="i-name" class="block text-xs font-semibold text-stone-600 mb-1">Nama Barang</label>
					<input
						id="i-name"
						type="text"
						bind:value={itemName}
						required
						placeholder="Contoh: Plastik Sampah 60x100"
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
					/>
				</div>
				<div>
					<label for="i-cat" class="block text-xs font-semibold text-stone-600 mb-1">Kategori</label>
					<select
						id="i-cat"
						bind:value={itemCategory}
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
					>
						{#each appStore.settings.expense_categories as cat}
							<option value={cat}>{cat}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="i-price" class="block text-xs font-semibold text-stone-600 mb-1">Harga Referensi / Terakhir (Rp)</label>
					<input
						id="i-price"
						type="text"
						inputmode="numeric"
						value={itemPrice}
						oninput={(e) => (itemPrice = formatInputNumber(e.currentTarget.value))}
						placeholder="0"
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
					/>
				</div>
				<button
					type="submit"
					disabled={busy}
					class="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm cursor-pointer"
				>
					{busy ? 'Menyimpan...' : 'Simpan'}
				</button>
			</form>
		</div>
	</div>
{/if}
