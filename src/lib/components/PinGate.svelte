<script lang="ts">
	import { Lock, Delete, Store } from 'lucide-svelte';

	let { shopName = 'Warung Prana', onUnlocked }: { shopName?: string; onUnlocked: () => void } =
		$props();

	let pin = $state('');
	let error = $state('');
	let loading = $state(false);

	function pressDigit(d: string) {
		if (pin.length >= 6 || loading) return;
		error = '';
		pin += d;
	}

	function backspace() {
		if (loading) return;
		error = '';
		pin = pin.slice(0, -1);
	}

	async function submit() {
		if (pin.length < 4 || loading) return;
		loading = true;
		error = '';
		try {
			const res = await fetch('/api/auth', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ pin })
			});
			const data = await res.json();
			if (!res.ok) {
				error = data.error || 'PIN salah';
				pin = '';
			} else {
				onUnlocked();
			}
		} catch {
			error = 'Gagal terhubung ke server';
		} finally {
			loading = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key >= '0' && e.key <= '9') {
			pressDigit(e.key);
		} else if (e.key === 'Backspace') {
			backspace();
		} else if (e.key === 'Enter' && pin.length >= 4) {
			submit();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="min-h-screen bg-stone-50 flex items-center justify-center p-4">
	<div class="w-full max-w-xs bg-white rounded-3xl shadow-xl border border-stone-200/80 p-6">
		<div class="flex flex-col items-center text-center mb-6">
			<div class="w-14 h-14 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-md mb-3">
				<Store class="w-7 h-7" />
			</div>
			<h1 class="text-lg font-bold text-stone-900">{shopName}</h1>
			<p class="text-xs text-stone-500 flex items-center gap-1 mt-1">
				<Lock class="w-3.5 h-3.5" /> Masukkan PIN Keamanan
			</p>
		</div>

		<!-- PIN dots -->
		<div class="flex justify-center gap-3 mb-4 min-h-8 items-center">
			{#each Array(6) as _, idx}
				<div
					class="w-3.5 h-3.5 rounded-full transition-all duration-150
					{idx < pin.length ? 'bg-teal-700 scale-110' : idx < 4 ? 'bg-stone-200' : 'bg-stone-100 border border-stone-200'}"
				></div>
			{/each}
		</div>

		{#if error}
			<p class="text-center text-xs font-medium text-rose-600 mb-4">{error}</p>
		{:else}
			<p class="text-center text-xs text-stone-400 mb-4">4 – 6 digit angka</p>
		{/if}

		<!-- Keypad -->
		<div class="grid grid-cols-3 gap-2.5 mb-4">
			{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as digit}
				<button
					type="button"
					onclick={() => pressDigit(digit)}
					class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xl font-semibold text-stone-800 border border-stone-200/70 transition cursor-pointer"
				>
					{digit}
				</button>
			{/each}
			<button
				type="button"
				onclick={() => (pin = '')}
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xs font-semibold text-stone-500 border border-stone-200/70 transition cursor-pointer"
			>
				Hapus
			</button>
			<button
				type="button"
				onclick={() => pressDigit('0')}
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xl font-semibold text-stone-800 border border-stone-200/70 transition cursor-pointer"
			>
				0
			</button>
			<button
				type="button"
				onclick={backspace}
				aria-label="Hapus satu angka"
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 flex items-center justify-center text-stone-600 border border-stone-200/70 transition cursor-pointer"
			>
				<Delete class="w-5 h-5" />
			</button>
		</div>

		<button
			type="button"
			disabled={pin.length < 4 || loading}
			onclick={submit}
			class="w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-400 text-white font-semibold text-sm transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
		>
			{loading ? 'Memeriksa...' : 'Buka Buku Kas'}
		</button>
	</div>
</div>
