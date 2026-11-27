<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import type { CatalogItemWithStats, CustomerWithStats, Transaction } from '$lib/types';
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
		History
	} from 'lucide-svelte';

	let activeTab = $state<'customers' | 'items'>('customers');
	let search = $state('');

	// Add/Edit Customer Modal
	let custModalOpen = $state(false);
	let editingCust = $state<CustomerWithStats | null>(null);
	let custName = $state('');
	let custChannel = $state('BCA');
	let custNotes = $state('');

	// Merge Customer Modal
	let mergeModalOpen = $state(false);
	let mergeSourceId = $state<number>(0);
	let mergeTargetId = $state<number>(0);

	// Customer History Drawer
	let historyCust = $state<CustomerWithStats | null>(null);
	let historyTxs = $state<Transaction[]>([]);
	let loadingHistory = $state(false);

	// Add/Edit Item Modal
	let itemModalOpen = $state(false);
	let editingItem = $state<CatalogItemWithStats | null>(null);
	let itemName = $state('');
	let itemCategory = $state('Plastik & Kemasan');
	let itemPrice = $state('');

	let busy = $state(false);

	let filteredCustomers = $derived.by(() => {
		const q = search.trim().toLowerCase();
		if (!q) return appStore.customers;
		return appStore.customers.filter(
			(c) => c.name.toLowerCase().includes(q) || c.preferred_channel.toLowerCase().includes(q)
		);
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
		custName = '';
		custChannel = appStore.settings.payment_channels[0] || 'BCA';
		custNotes = '';
		custModalOpen = true;
	}

	function openEditCustomer(c: CustomerWithStats) {
		editingCust = c;
		custName = c.name;
		custChannel = c.preferred_channel || 'BCA';
		custNotes = c.notes || '';
		custModalOpen = true;
	}

	async function saveCustomer() {
		if (!custName.trim()) return;
		busy = true;
		try {
			const url = editingCust ? `/api/customers/${editingCust.id}` : '/api/customers';
			const res = await fetch(url, {
				method: editingCust ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: custName.trim(),
					preferred_channel: custChannel,
					notes: custNotes.trim()
				})
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal menyimpan pelanggan', 'error');
				return;
			}
			appStore.notify(editingCust ? 'Data pelanggan diperbarui' : 'Pelanggan ditambahkan');
			custModalOpen = false;
			await appStore.reloadMaster();
			appStore.triggerRefresh();
		} finally {
			busy = false;
		}
	}

	async function removeCustomer(c: CustomerWithStats) {
		if (!confirm(`Hapus "${c.name}" dari daftar autocomplete? (Riwayat transaksi tetap aman)`)) return;
		const res = await fetch(`/api/customers/${c.id}`, { method: 'DELETE' });
		if (res.ok) {
			appStore.notify('Pelanggan dihapus dari daftar', 'info');
			await appStore.reloadMaster();
		}
	}

	async function openHistory(c: CustomerWithStats) {
		historyCust = c;
		loadingHistory = true;
		historyTxs = [];
		try {
			const res = await fetch(`/api/customers/${c.id}`);
			if (res.ok) {
				const data = await res.json();
				historyTxs = data.transactions || [];
			}
		} finally {
			loadingHistory = false;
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
				{#each filteredCustomers as c (c.id)}
					<div class="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<h3 class="font-bold text-stone-900 truncate">{c.name}</h3>
								<div class="flex items-center gap-1.5 mt-1">
									<span class="text-[10px] font-bold px-2 py-0.5 rounded-md border {getChannelBadgeStyle(c.preferred_channel, 'IN')}">
										{c.preferred_channel}
									</span>
									<span class="text-[11px] text-stone-400">
										{c.tx_count} transaksi
									</span>
								</div>
								{#if c.notes}
									<p class="text-xs text-stone-500 mt-1.5 truncate">{c.notes}</p>
								{/if}
							</div>
							<div class="text-right shrink-0">
								<div class="text-sm font-bold text-emerald-700 tabular-nums">
									{formatRupiah(c.total_amount)}
								</div>
								{#if c.last_date}
									<div class="text-[10px] text-stone-400 mt-0.5">
										Terakhir {formatDateShort(c.last_date)}
									</div>
								{/if}
							</div>
						</div>

						<div class="pt-2.5 border-t border-stone-100 flex items-center justify-between">
							<button
								type="button"
								onclick={() => openHistory(c)}
								class="text-xs font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
							>
								<History class="w-3.5 h-3.5" />
								Riwayat
							</button>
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
	<div class="fixed inset-0 z-50 bg-stone-950/45 flex items-center justify-center p-4">
		<div class="bg-white rounded-3xl w-full max-w-md p-5 shadow-xl border border-stone-200 space-y-4">
			<div class="flex items-center justify-between">
				<h2 class="font-bold text-stone-900">
					{editingCust ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
				</h2>
				<button type="button" onclick={() => (custModalOpen = false)} class="p-1.5 rounded-full hover:bg-stone-100 cursor-pointer">
					<X class="w-4 h-4" />
				</button>
			</div>

			<form onsubmit={(e) => { e.preventDefault(); saveCustomer(); }} class="space-y-3.5">
				<div>
					<label for="c-name" class="block text-xs font-semibold text-stone-600 mb-1">Nama Pelanggan</label>
					<input
						id="c-name"
						type="text"
						bind:value={custName}
						required
						placeholder="Contoh: Maria Ibu"
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
					/>
				</div>
				<div>
					<label for="c-ch" class="block text-xs font-semibold text-stone-600 mb-1">Metode Favorit</label>
					<select
						id="c-ch"
						bind:value={custChannel}
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
					>
						{#each appStore.settings.payment_channels as ch}
							<option value={ch}>{ch}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="c-notes" class="block text-xs font-semibold text-stone-600 mb-1">Catatan (opsional)</label>
					<input
						id="c-notes"
						type="text"
						bind:value={custNotes}
						placeholder="Alamat / keterangan singkat..."
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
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

<!-- Customer History Modal -->
{#if historyCust}
	<div class="fixed inset-0 z-50 bg-stone-950/45 flex items-end sm:items-center justify-center sm:p-4">
		<div class="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[82vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200">
			<div class="p-5 border-b border-stone-100 flex items-center justify-between">
				<div>
					<h2 class="font-bold text-stone-900">{historyCust.name}</h2>
					<p class="text-xs text-stone-500">
						Total {formatRupiah(historyCust.total_amount)} · {historyCust.tx_count} transaksi
					</p>
				</div>
				<button type="button" onclick={() => (historyCust = null)} class="p-1.5 rounded-full hover:bg-stone-100 cursor-pointer">
					<X class="w-5 h-5" />
				</button>
			</div>
			<div class="p-4 overflow-y-auto divide-y divide-stone-100">
				{#if loadingHistory}
					<p class="text-xs text-stone-400 text-center py-8">Memuat riwayat...</p>
				{:else if historyTxs.length === 0}
					<p class="text-xs text-stone-400 text-center py-8">Belum ada transaksi tercatat</p>
				{:else}
					{#each historyTxs as tx (tx.id)}
						<div class="py-2.5 flex items-center justify-between">
							<div>
								<div class="text-xs font-semibold text-stone-800">{formatDateShort(tx.date)}</div>
								<div class="flex items-center gap-1.5 mt-0.5">
									<span class="text-[10px] font-bold px-1.5 py-0.2 rounded border {getChannelBadgeStyle(tx.channel, 'IN')}">
										{tx.channel}
									</span>
									{#if tx.notes}
										<span class="text-[11px] text-stone-400">{tx.notes}</span>
									{/if}
								</div>
							</div>
							<div class="text-sm font-bold text-emerald-700 tabular-nums">
								{formatRupiah(tx.amount)}
							</div>
						</div>
					{/each}
				{/if}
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
