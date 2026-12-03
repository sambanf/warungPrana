<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import {
		formatDateShort,
		formatInputNumber,
		formatRupiah,
		getMinTxDateStr,
		getTodayDateStr,
		parseRupiahInput,
		TX_MAX_BACKDATE_DAYS
	} from '$lib/format';
	import {
		X,
		ArrowDownLeft,
		ArrowUpRight,
		Wallet,
		ShoppingBag,
		Trash2,
		Sparkles,
		Check
	} from 'lucide-svelte';

	const PAYOUT_PRESETS = [300_000, 500_000, 1_000_000, 1_500_000, 2_000_000];

	let type = $state<'IN' | 'OUT'>('IN');
	let outMode = $state<'PAYOUT' | 'BARANG'>('PAYOUT');
	let date = $state(getTodayDateStr());
	let channel = $state('BCA');
	let category = $state('Plastik & Kemasan');
	let customerName = $state('');
	let itemName = $state('');
	let payoutNote = $state('');
	let amountDisplay = $state('');
	let notes = $state('');

	let showCustSuggest = $state(false);
	let showItemSuggest = $state(false);
	let saving = $state(false);
	let confirmDelete = $state(false);
	let errorMsg = $state('');
	let dateError = $state('');
	let dateInputEl = $state<HTMLInputElement | null>(null);

	let todayDate = $state(getTodayDateStr());
	let minAllowedDate = $state(getMinTxDateStr(TX_MAX_BACKDATE_DAYS));

	let isHistoricalEdit = $derived(
		Boolean(appStore.editingTx && appStore.editingTx.date < minAllowedDate)
	);

	function validateDateField(val: string): string {
		if (!val) return 'Tanggal wajib diisi';
		const tx = appStore.editingTx;
		if (tx && val === tx.date) return '';
		if (val < minAllowedDate) {
			return `Tanggal maksimal ${TX_MAX_BACKDATE_DAYS} hari ke belakang (mulai ${formatDateShort(minAllowedDate)})`;
		}
		if (val > todayDate) {
			return `Tanggal tidak boleh melebihi hari ini (${formatDateShort(todayDate)})`;
		}
		return '';
	}

	// Sync form when modal opens
	$effect(() => {
		if (appStore.modalOpen) {
			todayDate = getTodayDateStr();
			minAllowedDate = getMinTxDateStr(TX_MAX_BACKDATE_DAYS);
			errorMsg = '';
			dateError = '';
			confirmDelete = false;
			const tx = appStore.editingTx;
			if (tx) {
				type = tx.type;
				date = tx.date;
				amountDisplay = formatInputNumber(String(tx.amount));
				notes = tx.notes || '';
				if (tx.type === 'IN') {
					channel = tx.channel || appStore.settings.payment_channels[0] || 'BCA';
					customerName = tx.customer_name || tx.description || '';
					itemName = '';
					payoutNote = '';
				} else {
					outMode = tx.channel.toUpperCase() === 'PAYOUT' ? 'PAYOUT' : 'BARANG';
					if (outMode === 'PAYOUT') {
						payoutNote = tx.description === 'Payout Kas' ? '' : tx.description;
						itemName = '';
					} else {
						itemName = tx.description || '';
						category = tx.category || appStore.settings.expense_categories[0] || 'Lainnya';
						payoutNote = '';
					}
				}
			} else {
				type = appStore.modalDefaultType;
				outMode = 'PAYOUT';
				const candidate = appStore.modalDefaultDate || todayDate;
				date =
					candidate >= minAllowedDate && candidate <= todayDate ? candidate : todayDate;
				channel = appStore.settings.payment_channels[0] || 'BCA';
				category = appStore.settings.expense_categories[0] || 'Plastik & Kemasan';
				customerName = '';
				itemName = '';
				payoutNote = '';
				amountDisplay = '';
				notes = '';
			}
		}
	});

	let filteredCustomers = $derived.by(() => {
		const q = customerName.trim().toLowerCase();
		if (!q) return appStore.customers.slice(0, 6);
		return appStore.customers
			.filter((c) => c.name.toLowerCase().includes(q))
			.slice(0, 8);
	});

	let filteredItems = $derived.by(() => {
		const q = itemName.trim().toLowerCase();
		if (!q) return appStore.items.slice(0, 6);
		return appStore.items
			.filter(
				(i) =>
					i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
			)
			.slice(0, 8);
	});

	let numericAmount = $derived(parseRupiahInput(amountDisplay));

	function handleAmountInput(e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		amountDisplay = formatInputNumber(target.value);
	}

	function appendThousands() {
		const current = parseRupiahInput(amountDisplay);
		if (current <= 0) return;
		amountDisplay = formatInputNumber(String(current * 1000));
	}

	function selectCustomer(c: { name: string; preferred_channel: string }) {
		customerName = c.name;
		if (c.preferred_channel && appStore.settings.payment_channels.includes(c.preferred_channel)) {
			channel = c.preferred_channel;
		}
		showCustSuggest = false;
	}

	function selectItem(it: { name: string; category: string; last_price: number }) {
		itemName = it.name;
		if (it.category) category = it.category;
		if (it.last_price > 0 && !amountDisplay) {
			amountDisplay = formatInputNumber(String(it.last_price));
		}
		showItemSuggest = false;
	}

	async function save(keepOpen = false) {
		errorMsg = '';
		const dErr = validateDateField(date);
		if (dErr) {
			dateError = dErr;
			errorMsg = dErr;
			dateInputEl?.focus();
			return;
		}
		dateError = '';
		if (numericAmount <= 0) {
			errorMsg = 'Masukkan nominal transaksi terlebih dahulu';
			return;
		}
		if (type === 'OUT' && outMode === 'BARANG' && !itemName.trim()) {
			errorMsg = 'Nama barang belanjaan wajib diisi';
			return;
		}

		saving = true;
		try {
			const payload =
				type === 'IN'
					? {
							date,
							type: 'IN',
							channel,
							category: '',
							customer_name: customerName.trim(),
							description: customerName.trim(),
							amount: numericAmount,
							notes: notes.trim()
						}
					: {
							date,
							type: 'OUT',
							channel: outMode,
							category: outMode === 'PAYOUT' ? 'Payout Kas' : category,
							customer_name: '',
							description:
								outMode === 'PAYOUT'
									? payoutNote.trim() || 'Payout Kas'
									: itemName.trim(),
							amount: numericAmount,
							notes: notes.trim()
						};

			const isEdit = Boolean(appStore.editingTx);
			const url = isEdit
				? `/api/transactions/${appStore.editingTx!.id}`
				: '/api/transactions';
			const res = await fetch(url, {
				method: isEdit ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const data = await res.json();
			if (!res.ok) {
				errorMsg = data.error || 'Gagal menyimpan transaksi';
				return;
			}

			appStore.notify(
				isEdit ? 'Transaksi berhasil diperbarui' : 'Transaksi berhasil dicatat'
			);
			appStore.triggerRefresh();
			appStore.reloadMaster();

			if (keepOpen && !isEdit) {
				customerName = '';
				itemName = '';
				payoutNote = '';
				amountDisplay = '';
				notes = '';
			} else {
				appStore.closeModal();
			}
		} catch {
			errorMsg = 'Koneksi gagal, coba lagi';
		} finally {
			saving = false;
		}
	}

	async function handleDelete() {
		if (!appStore.editingTx) return;
		saving = true;
		try {
			const res = await fetch(`/api/transactions/${appStore.editingTx.id}`, {
				method: 'DELETE'
			});
			if (!res.ok) {
				errorMsg = 'Gagal menghapus transaksi';
				return;
			}
			appStore.notify('Transaksi dihapus', 'info');
			appStore.triggerRefresh();
			appStore.closeModal();
		} catch {
			errorMsg = 'Gagal terhubung ke server';
		} finally {
			saving = false;
		}
	}
</script>

{#if appStore.modalOpen}
	<!-- Backdrop -->
	<div
		class="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
		role="dialog"
		aria-modal="true"
	>
		<!-- Click outside to close -->
		<button
			type="button"
			aria-label="Tutup modal"
			onclick={() => appStore.closeModal()}
			class="fixed inset-0 cursor-default"
		></button>

		<div
			class="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200 max-h-[92vh] flex flex-col overflow-hidden"
		>
			<!-- Header -->
			<div class="flex items-center justify-between px-5 py-4 border-b border-stone-100">
				<div>
					<h2 class="text-base font-bold text-stone-900">
						{appStore.editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
					</h2>
					<p class="text-xs text-stone-500">Saldo berjalan otomatis terhitung rapi</p>
				</div>
				<button
					type="button"
					onclick={() => appStore.closeModal()}
					class="w-9 h-9 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-500 cursor-pointer"
				>
					<X class="w-5 h-5" />
				</button>
			</div>

			<!-- Body -->
			<form
				onsubmit={(e) => {
					e.preventDefault();
					save(false);
				}}
				class="p-5 space-y-4 overflow-y-auto"
			>
				<!-- Type Toggle: IN vs OUT -->
				<div class="grid grid-cols-2 gap-2 p-1 bg-stone-100 rounded-2xl">
					<button
						type="button"
						onclick={() => (type = 'IN')}
						class="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer
						{type === 'IN'
							? 'bg-emerald-600 text-white shadow-sm'
							: 'text-stone-600 hover:text-stone-900'}"
					>
						<ArrowDownLeft class="w-4 h-4" />
						Pemasukan (IN)
					</button>
					<button
						type="button"
						onclick={() => (type = 'OUT')}
						class="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer
						{type === 'OUT'
							? 'bg-rose-600 text-white shadow-sm'
							: 'text-stone-600 hover:text-stone-900'}"
					>
						<ArrowUpRight class="w-4 h-4" />
						Pengeluaran (OUT)
					</button>
				</div>

				<!-- Date & Amount Row -->
				<div class="grid grid-cols-1 sm:grid-cols-5 gap-3">
					<div class="sm:col-span-2">
						<label for="tx-date" class="block text-xs font-semibold text-stone-600 mb-1.5">
							Tanggal
						</label>
						<input
							bind:this={dateInputEl}
							id="tx-date"
							name="date"
							type="date"
							bind:value={date}
							min={isHistoricalEdit ? undefined : minAllowedDate}
							max={todayDate}
							required
							aria-invalid={dateError ? 'true' : undefined}
							aria-describedby={dateError ? 'tx-date-err tx-date-help' : 'tx-date-help'}
							oninput={() => {
								if (dateError && !validateDateField(date)) dateError = '';
							}}
							onblur={() => {
								dateError = validateDateField(date);
							}}
							class="w-full rounded-xl border px-3 py-2.5 text-sm font-medium text-stone-900 focus:bg-white focus:outline-none
							{dateError
								? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
								: 'border-stone-200 bg-stone-50 focus:border-teal-600'}"
						/>
						{#if dateError}
							<p id="tx-date-err" class="mt-1 text-[11px] font-medium text-rose-600">
								{dateError}
							</p>
						{/if}
						<p id="tx-date-help" class="mt-1 text-[11px] text-stone-400">
							{#if isHistoricalEdit}
								Data lama ({formatDateShort(appStore.editingTx!.date)}). Ubah tanggal hanya bisa dalam 7 hari terakhir.
							{:else}
								Maks. {TX_MAX_BACKDATE_DAYS} hari lalu ({formatDateShort(minAllowedDate)} – hari ini)
							{/if}
						</p>
					</div>

					<div class="sm:col-span-3">
						<label for="tx-amount" class="block text-xs font-semibold text-stone-600 mb-1.5">
							Nominal (Rp)
						</label>
						<div class="relative flex items-center">
							<span class="absolute left-3.5 text-sm font-bold text-stone-400">Rp</span>
							<input
								id="tx-amount"
								type="text"
								inputmode="numeric"
								placeholder="0"
								value={amountDisplay}
								oninput={handleAmountInput}
								class="w-full rounded-xl border border-stone-200 bg-stone-50 pl-10 pr-16 py-2.5 text-base font-bold tabular-nums text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
							/>
							<button
								type="button"
								onclick={appendThousands}
								title="Tambah tiga nol (.000)"
								class="absolute right-2 px-2 py-1 rounded-lg bg-stone-200/80 hover:bg-teal-100 hover:text-teal-800 text-xs font-bold text-stone-600 transition cursor-pointer"
							>
								+000
							</button>
						</div>
					</div>
				</div>

				{#if type === 'IN'}
					<!-- Channel Selection -->
					<div>
						<span class="block text-xs font-semibold text-stone-600 mb-1.5">
							Metode Transfer / Masuk
						</span>
						<div class="flex flex-wrap gap-2">
							{#each appStore.settings.payment_channels as ch}
								<button
									type="button"
									onclick={() => (channel = ch)}
									class="px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer
									{channel === ch
										? ch.toUpperCase() === 'BCA'
											? 'bg-blue-600 text-white border-blue-600 shadow-sm'
											: ch.toUpperCase() === 'DANA'
												? 'bg-sky-500 text-white border-sky-500 shadow-sm'
												: 'bg-teal-700 text-white border-teal-700 shadow-sm'
										: 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'}"
								>
									{ch}
								</button>
							{/each}
						</div>
					</div>

					<!-- Customer Autocomplete -->
					<div class="relative">
						<label for="tx-cust" class="block text-xs font-semibold text-stone-600 mb-1.5">
							Nama Pelanggan / Pengirim
						</label>
						<input
							id="tx-cust"
							type="text"
							placeholder="Ketik nama pelanggan (misal: Maria Ibu, Aldi)..."
							bind:value={customerName}
							onfocus={() => (showCustSuggest = true)}
							onblur={() => setTimeout(() => (showCustSuggest = false), 180)}
							autocomplete="off"
							class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
						/>

						{#if showCustSuggest && filteredCustomers.length > 0}
							<div
								class="absolute left-0 right-0 top-full mt-1 z-20 bg-white rounded-2xl shadow-lg border border-stone-200 overflow-hidden max-h-52 overflow-y-auto"
							>
								{#each filteredCustomers as c (c.id)}
									<button
										type="button"
										onmousedown={() => selectCustomer(c)}
										class="w-full px-3.5 py-2.5 text-left hover:bg-teal-50 flex items-center justify-between text-sm border-b border-stone-50 last:border-0 cursor-pointer"
									>
										<span class="font-medium text-stone-800">{c.name}</span>
										<span class="text-xs px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 font-semibold">
											{c.preferred_channel} · {c.tx_count}x
										</span>
									</button>
								{/each}
							</div>
						{/if}

						{#if !customerName && appStore.customers.length > 0}
							<div class="mt-2 flex flex-wrap items-center gap-1.5">
								<span class="text-[11px] text-stone-400 flex items-center gap-1">
									<Sparkles class="w-3 h-3" /> Sering:
								</span>
								{#each appStore.customers.slice(0, 5) as c (c.id)}
									<button
										type="button"
										onclick={() => selectCustomer(c)}
										class="text-xs px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-teal-50 hover:text-teal-800 text-stone-700 font-medium transition cursor-pointer"
									>
										{c.name}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{:else}
					<!-- OUT Sub-mode: PAYOUT vs BELANJA BARANG -->
					<div>
						<span class="block text-xs font-semibold text-stone-600 mb-1.5">
							Jenis Pengeluaran
						</span>
						<div class="grid grid-cols-2 gap-2">
							<button
								type="button"
								onclick={() => (outMode = 'PAYOUT')}
								class="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-semibold transition cursor-pointer
								{outMode === 'PAYOUT'
									? 'bg-amber-50 border-amber-400 text-amber-900 shadow-xs'
									: 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'}"
							>
								<Wallet class="w-4 h-4" />
								PAYOUT / Tarik Kas
							</button>
							<button
								type="button"
								onclick={() => (outMode = 'BARANG')}
								class="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-semibold transition cursor-pointer
								{outMode === 'BARANG'
									? 'bg-rose-50 border-rose-400 text-rose-900 shadow-xs'
									: 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'}"
							>
								<ShoppingBag class="w-4 h-4" />
								Belanja Barang
							</button>
						</div>
					</div>

					{#if outMode === 'PAYOUT'}
						<!-- Quick Payout Presets -->
						<div>
							<span class="block text-xs font-semibold text-stone-500 mb-1.5">
								Nominal Cepat Payout
							</span>
							<div class="flex flex-wrap gap-1.5">
								{#each PAYOUT_PRESETS as preset}
									<button
										type="button"
										onclick={() => (amountDisplay = formatInputNumber(String(preset)))}
										class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer
										{numericAmount === preset
											? 'bg-amber-500 text-white border-amber-500'
											: 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100'}"
									>
										{formatRupiah(preset, { compact: true })}
									</button>
								{/each}
							</div>
						</div>

						<div>
							<label for="tx-payout-note" class="block text-xs font-semibold text-stone-600 mb-1.5">
								Keterangan Payout (opsional)
							</label>
							<input
								id="tx-payout-note"
								type="text"
								placeholder="Contoh: Setoran ke kas warung, Bayar Amidis..."
								bind:value={payoutNote}
								class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
							/>
						</div>
					{:else}
						<!-- Item Autocomplete -->
						<div class="relative">
							<label for="tx-item" class="block text-xs font-semibold text-stone-600 mb-1.5">
								Nama Barang / Belanjaan
							</label>
							<input
								id="tx-item"
								type="text"
								placeholder="Contoh: Plastik Sampah 60x100, BlueBand, Bihun..."
								bind:value={itemName}
								onfocus={() => (showItemSuggest = true)}
								onblur={() => setTimeout(() => (showItemSuggest = false), 180)}
								autocomplete="off"
								class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
							/>
							{#if showItemSuggest && filteredItems.length > 0}
								<div
									class="absolute left-0 right-0 top-full mt-1 z-20 bg-white rounded-2xl shadow-lg border border-stone-200 overflow-hidden max-h-52 overflow-y-auto"
								>
									{#each filteredItems as it (it.id)}
										<button
											type="button"
											onmousedown={() => selectItem(it)}
											class="w-full px-3.5 py-2.5 text-left hover:bg-rose-50 flex items-center justify-between text-sm border-b border-stone-50 last:border-0 cursor-pointer"
										>
											<div>
												<div class="font-medium text-stone-800">{it.name}</div>
												<div class="text-[11px] text-stone-400">{it.category}</div>
											</div>
											{#if it.last_price > 0}
												<span class="text-xs font-semibold text-stone-600 tabular-nums">
													{formatRupiah(it.last_price)}
												</span>
											{/if}
										</button>
									{/each}
								</div>
							{/if}
						</div>

						<!-- Category Chips -->
						<div>
							<span class="block text-xs font-semibold text-stone-600 mb-1.5">
								Kategori Barang
							</span>
							<div class="flex flex-wrap gap-1.5">
								{#each appStore.settings.expense_categories as cat}
									<button
										type="button"
										onclick={() => (category = cat)}
										class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer
										{category === cat
											? 'bg-rose-600 text-white border-rose-600'
											: 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'}"
									>
										{cat}
									</button>
								{/each}
							</div>
						</div>
					{/if}
				{/if}

				<!-- Extra Notes -->
				<div>
					<label for="tx-notes" class="block text-xs font-semibold text-stone-600 mb-1.5">
						Catatan Tambahan (opsional)
					</label>
					<input
						id="tx-notes"
						type="text"
						placeholder="Catatan singkat jika diperlukan..."
						bind:value={notes}
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
					/>
				</div>

				{#if errorMsg}
					<div
						role="alert"
						aria-live="polite"
						class="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
					>
						{errorMsg}
					</div>
				{/if}

				<!-- Actions -->
				<div class="pt-2 flex flex-col gap-2">
					<div class="flex gap-2">
						{#if appStore.editingTx}
							{#if !confirmDelete}
								<button
									type="button"
									onclick={() => (confirmDelete = true)}
									class="px-3.5 py-3 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center gap-1.5 text-sm font-semibold transition cursor-pointer"
								>
									<Trash2 class="w-4 h-4" />
								</button>
							{:else}
								<button
									type="button"
									disabled={saving}
									onclick={handleDelete}
									class="px-3.5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
								>
									Yakin Hapus?
								</button>
							{/if}
						{/if}

						<button
							type="submit"
							disabled={saving}
							class="flex-1 py-3 rounded-xl text-sm font-bold text-white shadow-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60
							{type === 'IN'
								? 'bg-emerald-600 hover:bg-emerald-700'
								: 'bg-rose-600 hover:bg-rose-700'}"
						>
							<Check class="w-4 h-4" />
							{saving
								? 'Menyimpan...'
								: appStore.editingTx
									? 'Simpan Perubahan'
									: 'Simpan Transaksi'}
						</button>
					</div>

					{#if !appStore.editingTx}
						<button
							type="button"
							disabled={saving}
							onclick={() => save(true)}
							class="w-full py-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-600 transition cursor-pointer"
						>
							Simpan & Catat Lagi
						</button>
					{/if}
				</div>
			</form>
		</div>
	</div>
{/if}
