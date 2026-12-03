<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import {
		formatInputNumber,
		formatRupiah,
		getCurrentMonthStr,
		parseRupiahInput
	} from '$lib/format';
	import {
		Store,
		Download,
		Upload,
		ShieldCheck,
		Plus,
		X,
		FileSpreadsheet,
		FileUp,
		Database,
		History,
		ChevronRight,
		Info
	} from 'lucide-svelte';

	let { data } = $props();

	let shopName = $state('');
	let openingInput = $state('');
	let channels = $state<string[]>([]);
	let categories = $state<string[]>([]);
	let newChannel = $state('');
	let newCategory = $state('');

	let exportMonth = $state(getCurrentMonthStr());
	let exportYear = $state(Number(getCurrentMonthStr().slice(0, 4)));

	// PIN Form
	let currentPin = $state('');
	let newPin = $state('');
	let savingPin = $state(false);

	let savingBasic = $state(false);
	let restoring = $state(false);

	$effect(() => {
		shopName = appStore.settings.shop_name;
		openingInput = formatInputNumber(String(appStore.settings.opening_balance), true);
		channels = [...appStore.settings.payment_channels];
		categories = [...appStore.settings.expense_categories];
	});

	let parsedOpening = $derived(parseRupiahInput(openingInput, true));

	async function saveBasicSettings() {
		savingBasic = true;
		try {
			const res = await fetch('/api/settings', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					shop_name: shopName.trim() || 'Warung Prana',
					opening_balance: parsedOpening,
					opening_configured: true,
					payment_channels: channels,
					expense_categories: categories
				})
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal menyimpan pengaturan', 'error');
				return;
			}
			appStore.settings = data;
			appStore.notify('Pengaturan berhasil disimpan');
			appStore.triggerRefresh();
		} finally {
			savingBasic = false;
		}
	}

	function addChannel() {
		const v = newChannel.trim();
		if (!v || channels.some((c) => c.toLowerCase() === v.toLowerCase())) return;
		channels = [...channels, v];
		newChannel = '';
	}

	function removeChannel(ch: string) {
		if (channels.length <= 1) {
			appStore.notify('Minimal harus ada 1 metode pemasukan', 'error');
			return;
		}
		channels = channels.filter((c) => c !== ch);
	}

	function addCategory() {
		const v = newCategory.trim();
		if (!v || categories.some((c) => c.toLowerCase() === v.toLowerCase())) return;
		categories = [...categories, v];
		newCategory = '';
	}

	function removeCategory(cat: string) {
		if (categories.length <= 1) {
			appStore.notify('Minimal harus ada 1 kategori belanja', 'error');
			return;
		}
		categories = categories.filter((c) => c !== cat);
	}

	async function updatePin(disable = false) {
		savingPin = true;
		try {
			const res = await fetch('/api/settings', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'set_pin',
					current_pin: currentPin,
					new_pin: disable ? '' : newPin
				})
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal mengatur PIN', 'error');
				return;
			}
			appStore.settings = data;
			currentPin = '';
			newPin = '';
			appStore.notify(disable ? 'PIN keamanan dinonaktifkan' : 'PIN keamanan berhasil disimpan');
		} finally {
			savingPin = false;
		}
	}

	// Excel import
	type ImportSummary = {
		count: number;
		count_in: number;
		count_out: number;
		total_in: number;
		total_out: number;
		first_date: string | null;
		last_date: string | null;
	};
	type ImportCheck = {
		summary: ImportSummary;
		errors: { row: number; message: string }[];
		error_count: number;
	};
	let importFile = $state<File | null>(null);
	let importMode = $state<'append' | 'replace'>('append');
	let importCheck = $state<ImportCheck | null>(null);
	let importBusy = $state(false);
	let importInput = $state<HTMLInputElement | null>(null);

	function resetImport() {
		importFile = null;
		importCheck = null;
		if (importInput) importInput.value = '';
	}

	async function sendImport(dryRun: boolean) {
		if (!importFile) return null;
		const fd = new FormData();
		fd.append('file', importFile);
		fd.append('mode', importMode);
		if (dryRun) fd.append('dry_run', '1');
		const res = await fetch('/api/import/excel', { method: 'POST', body: fd });
		return { res, data: await res.json() };
	}

	async function handleImportFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		importFile = input.files?.[0] ?? null;
		importCheck = null;
		if (!importFile) return;
		importBusy = true;
		try {
			const out = await sendImport(true);
			if (!out) return;
			if (!out.res.ok) {
				appStore.notify(out.data.error || 'Gagal membaca file Excel', 'error');
				resetImport();
				return;
			}
			importCheck = out.data;
		} catch {
			appStore.notify('Gagal membaca file Excel', 'error');
			resetImport();
		} finally {
			importBusy = false;
		}
	}

	async function confirmImport() {
		if (!importFile || !importCheck) return;
		if (
			importMode === 'replace' &&
			!confirm('Mode "Ganti Semua" akan MENGHAPUS semua transaksi, pelanggan & barang yang ada sekarang. Lanjutkan?')
		) {
			return;
		}
		importBusy = true;
		try {
			const out = await sendImport(false);
			if (!out) return;
			if (!out.res.ok) {
				appStore.notify(out.data.error || 'Gagal import Excel', 'error');
				if (out.data.summary) importCheck = out.data;
				return;
			}
			appStore.notify(`Import berhasil: ${out.data.imported} transaksi`);
			resetImport();
			await appStore.loadBootstrap();
			appStore.triggerRefresh();
		} catch {
			appStore.notify('Gagal import Excel', 'error');
		} finally {
			importBusy = false;
		}
	}

	async function handleRestoreFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		if (
			!confirm(
				'Restore backup akan MENGGANTI semua data transaksi & pelanggan yang ada sekarang. Lanjutkan?'
			)
		) {
			input.value = '';
			return;
		}

		restoring = true;
		try {
			const text = await file.text();
			const payload = JSON.parse(text);
			const res = await fetch('/api/backup/restore', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal restore backup', 'error');
				return;
			}
			appStore.notify(
				`Backup dipulihkan: ${data.transactionsRestored} transaksi, ${data.customersRestored} pelanggan`
			);
			await appStore.loadBootstrap();
			appStore.triggerRefresh();
		} catch {
			appStore.notify('File JSON tidak valid', 'error');
		} finally {
			restoring = false;
			input.value = '';
		}
	}
</script>

<div class="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
	<div>
		<h1 class="text-xl font-bold text-stone-900">Pengaturan & Backup</h1>
		<p class="text-xs text-stone-500">Atur saldo awal, metode pembayaran, log input, export Excel, backup & PIN</p>
	</div>

	<!-- Quick Menu: Log Input Terbaru -->
	<a
		href="/pengaturan/log"
		class="group bg-white rounded-2xl border border-stone-200/80 hover:border-teal-300 p-4 shadow-2xs flex items-center justify-between gap-3 transition"
	>
		<div class="flex items-center gap-3 min-w-0">
			<div class="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
				<History class="w-5 h-5" />
			</div>
			<div class="min-w-0">
				<h2 class="font-bold text-stone-900 text-sm group-hover:text-teal-800 transition">
					Log Input Terbaru
				</h2>
				<p class="text-xs text-stone-500">
					Pantau transaksi terakhir yang dicatat, cek beda tanggal & riwayat ubah/hapus
				</p>
			</div>
		</div>
		<ChevronRight class="w-5 h-5 text-stone-400 group-hover:text-teal-700 group-hover:translate-x-0.5 transition shrink-0" />
	</a>

	<!-- Card 1: Identitas & Saldo Awal -->
	<form
		onsubmit={(e) => {
			e.preventDefault();
			saveBasicSettings();
		}}
		class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-5"
	>
		<div class="flex items-center gap-2.5 border-b border-stone-100 pb-3">
			<Store class="w-5 h-5 text-teal-700" />
			<h2 class="font-bold text-stone-900 text-sm">Toko & Saldo Awal</h2>
		</div>

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
			<div>
				<label for="s-name" class="block text-xs font-semibold text-stone-600 mb-1.5">Nama Toko</label>
				<input
					id="s-name"
					type="text"
					bind:value={shopName}
					class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-semibold focus:bg-white focus:border-teal-600 focus:outline-none"
				/>
			</div>

			<div>
				<label for="s-open" class="block text-xs font-semibold text-stone-600 mb-1.5">
					Saldo Awal Keseluruhan (bisa minus)
				</label>
				<div class="relative">
					<span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">Rp</span>
					<input
						id="s-open"
						type="text"
						inputmode="text"
						value={openingInput}
						oninput={(e) => (openingInput = formatInputNumber(e.currentTarget.value, true))}
						placeholder="0 atau -484.636"
						class="w-full rounded-xl border border-stone-200 bg-stone-50 pl-10 pr-3.5 py-2.5 text-sm font-bold tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
					/>
				</div>
				<p class="text-[11px] text-stone-400 mt-1">
					Preview: <strong class="{parsedOpening < 0 ? 'text-rose-600' : 'text-teal-700'}">{formatRupiah(parsedOpening)}</strong>
				</p>
			</div>
		</div>

		<!-- Payment Channels -->
		<div class="pt-2 border-t border-stone-100">
			<span class="block text-xs font-semibold text-stone-600 mb-2">
				Metode Pemasukan (Transfer / Kas)
			</span>
			<div class="flex flex-wrap gap-1.5 mb-2.5">
				{#each channels as ch}
					<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 text-stone-800 text-xs font-semibold">
						{ch}
						<button type="button" onclick={() => removeChannel(ch)} class="text-stone-400 hover:text-rose-600 cursor-pointer">
							<X class="w-3.5 h-3.5" />
						</button>
					</span>
				{/each}
			</div>
			<div class="flex gap-2 max-w-sm">
				<input
					type="text"
					placeholder="Tambah metode (misal: Mandiri, GoPay)..."
					bind:value={newChannel}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							addChannel();
						}
					}}
					class="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs focus:bg-white focus:border-teal-600 focus:outline-none"
				/>
				<button
					type="button"
					onclick={addChannel}
					class="px-3 py-2 rounded-xl bg-stone-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
				>
					<Plus class="w-3.5 h-3.5" /> Tambah
				</button>
			</div>
		</div>

		<!-- Expense Categories -->
		<div class="pt-2 border-t border-stone-100">
			<span class="block text-xs font-semibold text-stone-600 mb-2">
				Kategori Belanja Barang
			</span>
			<div class="flex flex-wrap gap-1.5 mb-2.5">
				{#each categories as cat}
					<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-800 text-xs font-semibold">
						{cat}
						<button type="button" onclick={() => removeCategory(cat)} class="text-rose-400 hover:text-rose-700 cursor-pointer">
							<X class="w-3.5 h-3.5" />
						</button>
					</span>
				{/each}
			</div>
			<div class="flex gap-2 max-w-sm">
				<input
					type="text"
					placeholder="Tambah kategori barang..."
					bind:value={newCategory}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							addCategory();
						}
					}}
					class="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs focus:bg-white focus:border-teal-600 focus:outline-none"
				/>
				<button
					type="button"
					onclick={addCategory}
					class="px-3 py-2 rounded-xl bg-stone-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
				>
					<Plus class="w-3.5 h-3.5" /> Tambah
				</button>
			</div>
		</div>

		<div class="pt-2 flex justify-end">
			<button
				type="submit"
				disabled={savingBasic}
				class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-xs transition cursor-pointer"
			>
				{savingBasic ? 'Menyimpan...' : 'Simpan Pengaturan'}
			</button>
		</div>
	</form>

	<!-- Card 2: Export Excel & Backup JSON -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
		<div class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4">
			<div class="flex items-center gap-2.5 border-b border-stone-100 pb-3">
				<FileSpreadsheet class="w-5 h-5 text-emerald-700" />
				<h2 class="font-bold text-stone-900 text-sm">Export Laporan Excel (.xlsx)</h2>
			</div>

			<div class="space-y-3">
				<div>
					<label for="exp-m" class="block text-xs font-semibold text-stone-600 mb-1">Laporan Bulanan</label>
					<div class="flex gap-2">
						<input
							id="exp-m"
							type="month"
							bind:value={exportMonth}
							class="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold"
						/>
						<a
							download
							href="/api/export/excel?type=month&month={exportMonth}"
							class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
						>
							<Download class="w-3.5 h-3.5" /> Unduh
						</a>
					</div>
				</div>

				<div>
					<label for="exp-y" class="block text-xs font-semibold text-stone-600 mb-1">Laporan Tahunan (12 Bulan)</label>
					<div class="flex gap-2">
						<input
							id="exp-y"
							type="number"
							min="2020"
							max="2099"
							bind:value={exportYear}
							class="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold tabular-nums"
						/>
						<a
							download
							href="/api/export/excel?type=year&year={exportYear}"
							class="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5"
						>
							<Download class="w-3.5 h-3.5" /> Unduh
						</a>
					</div>
				</div>
			</div>
		</div>

		<div class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4">
			<div class="flex items-center gap-2.5 border-b border-stone-100 pb-3">
				<Database class="w-5 h-5 text-blue-700" />
				<h2 class="font-bold text-stone-900 text-sm">Backup & Restore Data</h2>
			</div>
			<p class="text-xs text-stone-500">
				Simpan seluruh database (transaksi, pelanggan, barang, & saldo awal) ke file JSON untuk cadangan rutin.
			</p>
			<div class="flex flex-col gap-2.5">
				<a
					download
					href="/api/backup"
					class="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
				>
					<Download class="w-4 h-4" />
					Download Backup (.json)
				</a>

				<label
					class="w-full py-2.5 px-4 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
				>
					<Upload class="w-4 h-4" />
					{restoring ? 'Memulihkan...' : 'Restore dari File Backup (.json)'}
					<input
						type="file"
						accept="application/json,.json"
						onchange={handleRestoreFile}
						disabled={restoring}
						class="hidden"
					/>
				</label>
			</div>
		</div>
	</div>

	<!-- Card: Import Excel -->
	<div class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4">
		<div class="flex items-center gap-2.5 border-b border-stone-100 pb-3">
			<FileUp class="w-5 h-5 text-amber-700" />
			<h2 class="font-bold text-stone-900 text-sm">Import Transaksi dari Excel</h2>
		</div>
		<p class="text-xs text-stone-500">
			Unduh template, isi transaksi (satu baris satu transaksi), lalu upload. File dicek dulu sebelum disimpan.
		</p>

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
			<a
				download
				href="/api/import/excel"
				class="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
			>
				<Download class="w-4 h-4" />
				Download Template Import (.xlsx)
			</a>
			<label
				class="w-full py-2.5 px-4 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
			>
				<Upload class="w-4 h-4" />
				{importBusy && !importCheck ? 'Memeriksa file...' : importFile ? importFile.name : 'Pilih File Excel (.xlsx)'}
				<input
					bind:this={importInput}
					type="file"
					accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
					onchange={handleImportFile}
					disabled={importBusy}
					class="hidden"
				/>
			</label>
		</div>

		{#if importCheck}
			<div class="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
				<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
					<div>
						<div class="text-stone-500">Jumlah baris</div>
						<div class="font-bold text-stone-900 tabular-nums">{importCheck.summary.count}</div>
					</div>
					<div>
						<div class="text-stone-500">Periode</div>
						<div class="font-bold text-stone-900 tabular-nums">
							{importCheck.summary.first_date ?? '-'} s/d {importCheck.summary.last_date ?? '-'}
						</div>
					</div>
					<div>
						<div class="text-stone-500">Total IN ({importCheck.summary.count_in})</div>
						<div class="font-bold text-teal-700 tabular-nums">{formatRupiah(importCheck.summary.total_in)}</div>
					</div>
					<div>
						<div class="text-stone-500">Total OUT ({importCheck.summary.count_out})</div>
						<div class="font-bold text-rose-600 tabular-nums">{formatRupiah(importCheck.summary.total_out)}</div>
					</div>
				</div>

				{#if importCheck.error_count > 0}
					<div class="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 space-y-1">
						<div class="font-bold">{importCheck.error_count} baris bermasalah — perbaiki di Excel lalu pilih file lagi:</div>
						<ul class="list-disc pl-4 max-h-40 overflow-y-auto">
							{#each importCheck.errors as err}
								<li>Baris {err.row}: {err.message}</li>
							{/each}
						</ul>
					</div>
				{:else}
					<fieldset class="flex flex-col sm:flex-row gap-2 text-xs">
						<legend class="sr-only">Mode import</legend>
						<label class="flex items-center gap-2 cursor-pointer">
							<input type="radio" bind:group={importMode} value="append" />
							<span><strong>Tambahkan</strong> ke data yang ada</span>
						</label>
						<label class="flex items-center gap-2 cursor-pointer sm:ml-4">
							<input type="radio" bind:group={importMode} value="replace" />
							<span><strong class="text-rose-700">Ganti Semua</strong> data dengan isi file</span>
						</label>
					</fieldset>
				{/if}

				<div class="flex justify-end gap-2">
					<button
						type="button"
						onclick={resetImport}
						disabled={importBusy}
						class="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
					>
						Batal
					</button>
					{#if importCheck.error_count === 0 && importCheck.summary.count > 0}
						<button
							type="button"
							onclick={confirmImport}
							disabled={importBusy}
							class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
						>
							{importBusy ? 'Mengimport...' : `Import ${importCheck.summary.count} Transaksi`}
						</button>
					{/if}
				</div>
			</div>
		{/if}
	</div>

	<!-- Card 3: PIN Keamanan Online -->
	<div class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4">
		<div class="flex items-center justify-between border-b border-stone-100 pb-3">
			<div class="flex items-center gap-2.5">
				<ShieldCheck class="w-5 h-5 text-teal-700" />
				<div>
					<h2 class="font-bold text-stone-900 text-sm">Kunci PIN Keamanan (Online)</h2>
					<p class="text-[11px] text-stone-500">
						Lindungi buku kas saat diakses lewat internet / Cloudflare Tunnel / CasaOS
					</p>
				</div>
			</div>
			<span
				class="text-[11px] font-bold px-2.5 py-1 rounded-full
				{appStore.settings.has_pin ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500'}"
			>
				{appStore.settings.has_pin ? 'PIN Aktif' : 'Belum Aktif'}
			</span>
		</div>

		{#if appStore.settings.pin_from_env}
			<p class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
				PIN saat ini dikontrol melalui environment variable <code class="font-mono font-bold">APP_PIN</code> di Docker / CasaOS. Ubah lewat konfigurasi container jika ingin menggantinya.
			</p>
		{:else}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					updatePin(false);
				}}
				class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
			>
				{#if appStore.settings.has_pin}
					<div>
						<label for="p-old" class="block text-xs font-semibold text-stone-600 mb-1">PIN Lama</label>
						<input
							id="p-old"
							type="password"
							inputmode="numeric"
							maxlength="6"
							bind:value={currentPin}
							required
							placeholder="••••"
							class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm tracking-widest"
						/>
					</div>
				{/if}
				<div>
					<label for="p-new" class="block text-xs font-semibold text-stone-600 mb-1">
						{appStore.settings.has_pin ? 'PIN Baru (4-6 digit)' : 'Buat PIN (4-6 digit angka)'}
					</label>
					<input
						id="p-new"
						type="password"
						inputmode="numeric"
						maxlength="6"
						bind:value={newPin}
						required
						placeholder="Contoh: 1234"
						class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm tracking-widest"
					/>
				</div>
				<div class="flex gap-2">
					<button
						type="submit"
						disabled={savingPin || newPin.length < 4}
						class="flex-1 py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-400 text-white text-xs font-bold cursor-pointer"
					>
						{appStore.settings.has_pin ? 'Ganti PIN' : 'Aktifkan PIN'}
					</button>
					{#if appStore.settings.has_pin}
						<button
							type="button"
							disabled={savingPin || !currentPin}
							onclick={() => updatePin(true)}
							class="py-2.5 px-3 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 text-xs font-bold cursor-pointer"
						>
							Matikan
						</button>
					{/if}
				</div>
			</form>
		{/if}
	</div>

	<!-- Card 4: Tentang Aplikasi & Versi -->
	<div class="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-3">
		<div class="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
			<div class="flex items-center gap-2.5">
				<Info class="w-5 h-5 text-teal-700" />
				<h2 class="font-bold text-stone-900 text-sm">Tentang Aplikasi</h2>
			</div>
			<span class="text-[11px] font-bold font-mono px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
				v{data.appVersion}
			</span>
		</div>

		<div class="flex items-start gap-3">
			<div class="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
				<Store class="w-5 h-5" />
			</div>
			<div class="min-w-0 space-y-1">
				<div class="font-bold text-stone-900 text-sm">
					{appStore.settings.shop_name} — Buku Kas Digital
				</div>
				<p class="text-xs text-stone-500 leading-relaxed">
					Aplikasi pencatatan kas & transferan harian (pemasukan, payout, belanja barang), saldo berjalan otomatis, cek transfer, laporan grafik, serta backup & export Excel.
				</p>
			</div>
		</div>

		<div class="pt-2 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-stone-500">
			<div class="rounded-xl bg-stone-50 px-3 py-2 flex items-center justify-between sm:block">
				<span class="text-stone-400">Versi Aplikasi</span>
				<div class="font-bold text-stone-800 font-mono">v{data.appVersion}</div>
			</div>
			<div class="rounded-xl bg-stone-50 px-3 py-2 flex items-center justify-between sm:block">
				<span class="text-stone-400">Batas Input Tanggal</span>
				<div class="font-bold text-stone-800">Maks. 7 hari ke belakang</div>
			</div>
			<div class="rounded-xl bg-stone-50 px-3 py-2 flex items-center justify-between sm:block">
				<span class="text-stone-400">Penyimpanan</span>
				<div class="font-bold text-stone-800">SQLite Lokal</div>
			</div>
		</div>
	</div>
</div>
