<script lang="ts">
	import { appStore } from '$lib/stores.svelte';
	import type { CustomerWithStats } from '$lib/types';
	import { X } from 'lucide-svelte';

	let {
		customer = null,
		onclose,
		onsaved
	}: {
		customer?: CustomerWithStats | null;
		onclose: () => void;
		onsaved?: (c: CustomerWithStats) => void;
	} = $props();

	// Form fields are seeded once from the customer being edited.
	// svelte-ignore state_referenced_locally
	const c = customer;
	let name = $state(c?.name ?? '');
	let channel = $state(c?.preferred_channel || appStore.settings.payment_channels[0] || 'BCA');
	let phone = $state(c?.phone ?? '');
	let accountName = $state(c?.account_name ?? '');
	let area = $state(c?.area ?? '');
	let address = $state(c?.address ?? '');
	let notes = $state(c?.notes ?? '');
	let busy = $state(false);

	const inputCls =
		'w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-teal-600 focus:outline-none';

	async function save() {
		if (!name.trim()) return;
		busy = true;
		try {
			const res = await fetch(c ? `/api/customers/${c.id}` : '/api/customers', {
				method: c ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: name.trim(),
					preferred_channel: channel,
					phone: phone.trim(),
					account_name: accountName.trim(),
					area: area.trim(),
					address: address.trim(),
					notes: notes.trim()
				})
			});
			const data = await res.json();
			if (!res.ok) {
				appStore.notify(data.error || 'Gagal menyimpan pelanggan', 'error');
				return;
			}
			appStore.notify(c ? 'Data pelanggan diperbarui' : 'Pelanggan ditambahkan');
			await appStore.reloadMaster();
			appStore.triggerRefresh();
			onsaved?.(data);
			onclose();
		} finally {
			busy = false;
		}
	}
</script>

<div class="fixed inset-0 z-50 bg-stone-950/45 flex items-end sm:items-center justify-center sm:p-4">
	<div
		class="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[92vh] flex flex-col shadow-xl border border-stone-200"
		role="dialog"
		aria-modal="true"
		aria-labelledby="cust-form-title"
	>
		<div class="flex items-center justify-between px-5 pt-5 pb-3">
			<h2 id="cust-form-title" class="font-bold text-stone-900">{c ? 'Edit Pelanggan' : 'Tambah Pelanggan'}</h2>
			<button type="button" onclick={onclose} aria-label="Tutup" class="p-1.5 rounded-full hover:bg-stone-100 cursor-pointer">
				<X class="w-4 h-4" />
			</button>
		</div>

		<form
			onsubmit={(e) => {
				e.preventDefault();
				save();
			}}
			class="px-5 pb-5 space-y-3.5 overflow-y-auto"
		>
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
				<div class="sm:col-span-2">
					<label for="cf-name" class="block text-xs font-semibold text-stone-600 mb-1">Nama Pelanggan</label>
					<input id="cf-name" type="text" bind:value={name} required placeholder="Contoh: Maria Ibu" class={inputCls} />
				</div>
				<div>
					<label for="cf-ch" class="block text-xs font-semibold text-stone-600 mb-1">Metode Favorit</label>
					<select id="cf-ch" bind:value={channel} class={inputCls}>
						{#each appStore.settings.payment_channels as ch}
							<option value={ch}>{ch}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="cf-phone" class="block text-xs font-semibold text-stone-600 mb-1">No. HP / WhatsApp</label>
					<input
						id="cf-phone"
						type="tel"
						inputmode="tel"
						autocomplete="off"
						bind:value={phone}
						placeholder="0812xxxxxxx"
						class={inputCls}
					/>
				</div>
				<div>
					<label for="cf-acc" class="block text-xs font-semibold text-stone-600 mb-1">Nama di Rekening / E-Wallet</label>
					<input id="cf-acc" type="text" bind:value={accountName} placeholder="Nama yang muncul di mutasi" class={inputCls} />
				</div>
				<div>
					<label for="cf-area" class="block text-xs font-semibold text-stone-600 mb-1">Area / Kompleks</label>
					<input id="cf-area" type="text" bind:value={area} placeholder="Contoh: Kosan Ibu Jeni" class={inputCls} />
				</div>
				<div class="sm:col-span-2">
					<label for="cf-addr" class="block text-xs font-semibold text-stone-600 mb-1">Alamat</label>
					<textarea id="cf-addr" rows="2" bind:value={address} placeholder="Jalan, nomor rumah / kamar..." class="{inputCls} resize-none"></textarea>
				</div>
				<div class="sm:col-span-2">
					<label for="cf-notes" class="block text-xs font-semibold text-stone-600 mb-1">Catatan</label>
					<input id="cf-notes" type="text" bind:value={notes} placeholder="Pesanan favorit, alergi, dll." class={inputCls} />
				</div>
			</div>
			<button
				type="submit"
				disabled={busy}
				class="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
			>
				{busy ? 'Menyimpan...' : 'Simpan'}
			</button>
		</form>
	</div>
</div>
