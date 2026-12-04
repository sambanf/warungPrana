<script lang="ts">
	import { onMount } from 'svelte';
	import { Lock, Delete, Store, ShieldAlert } from 'lucide-svelte';

	interface PinLockInfo {
		locked: boolean;
		failed_attempts: number;
		locked_until: number;
		remaining_seconds: number;
		next_lock_at: number;
	}

	let {
		shopName = 'Warung Prana',
		initialLock,
		onUnlocked
	}: {
		shopName?: string;
		initialLock?: PinLockInfo;
		onUnlocked: () => void;
	} = $props();

	let pin = $state('');
	let error = $state('');
	let loading = $state(false);
	let failedAttempts = $state(0);
	let remainingSeconds = $state(0);
	let unlockAtMs = $state(0);

	let isLocked = $derived(remainingSeconds > 0);

	function applyLockStatus(lock?: PinLockInfo | null) {
		if (!lock) return;
		failedAttempts = lock.failed_attempts || 0;
		if (lock.locked && lock.remaining_seconds > 0) {
			remainingSeconds = lock.remaining_seconds;
			unlockAtMs = Date.now() + lock.remaining_seconds * 1000;
			pin = '';
		} else {
			remainingSeconds = 0;
			unlockAtMs = 0;
		}
	}

	$effect(() => {
		applyLockStatus(initialLock);
	});

	// Sync fresh lock status on mount (handles back/forward cache or lock triggered elsewhere)
	onMount(async () => {
		try {
			const res = await fetch('/api/auth');
			if (res.ok) {
				const data = await res.json();
				if (data.authenticated) {
					onUnlocked();
					return;
				}
				applyLockStatus(data.lock);
			}
		} catch {
			// ignore transient error
		}
	});

	// Live countdown timer while locked
	$effect(() => {
		if (unlockAtMs <= 0) return;

		const tick = () => {
			const left = Math.ceil((unlockAtMs - Date.now()) / 1000);
			if (left <= 0) {
				remainingSeconds = 0;
				unlockAtMs = 0;
				error = '';
			} else {
				remainingSeconds = left;
			}
		};

		tick();
		const id = setInterval(tick, 1000);
		return () => clearInterval(id);
	});

	function formatCountdown(totalSecs: number): string {
		const secs = Math.max(0, Math.ceil(totalSecs));
		const h = Math.floor(secs / 3600);
		const m = Math.floor((secs % 3600) / 60);
		const s = secs % 60;
		const pad = (n: number) => String(n).padStart(2, '0');
		if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
		return `${pad(m)}:${pad(s)}`;
	}

	function pressDigit(d: string) {
		if (pin.length >= 6 || loading || isLocked) return;
		error = '';
		pin += d;
	}

	function backspace() {
		if (loading || isLocked) return;
		error = '';
		pin = pin.slice(0, -1);
	}

	async function submit() {
		if (pin.length < 4 || loading || isLocked) return;
		loading = true;
		error = '';
		try {
			const res = await fetch('/api/auth', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ pin })
			});
			const data = await res.json();
			if (data?.lock) {
				applyLockStatus(data.lock);
			}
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
		if (isLocked) return;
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

<div class="min-h-dvh bg-stone-50 flex items-center justify-center p-4">
	<div class="w-full max-w-xs bg-white rounded-3xl shadow-xl border border-stone-200/80 p-6">
		<div class="flex flex-col items-center text-center mb-5">
			<div
				class="w-14 h-14 rounded-2xl text-white flex items-center justify-center shadow-md mb-3 transition-colors
				{isLocked ? 'bg-rose-600' : 'bg-teal-700'}"
			>
				{#if isLocked}
					<ShieldAlert class="w-7 h-7" />
				{:else}
					<Store class="w-7 h-7" />
				{/if}
			</div>
			<h1 class="text-lg font-bold text-stone-900">{shopName}</h1>
			<p class="text-xs text-stone-500 flex items-center gap-1 mt-1">
				<Lock class="w-3.5 h-3.5" />
				{isLocked ? 'Aplikasi Dikunci Sementara' : 'Masukkan PIN Keamanan'}
			</p>
		</div>

		{#if isLocked}
			<div
				role="alert"
				aria-live="polite"
				class="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-center mb-5 space-y-1.5"
			>
				<p class="text-xs font-semibold text-rose-700">
					Terlalu banyak percobaan PIN salah ({failedAttempts}x)
				</p>
				<div class="text-2xl font-bold text-rose-800 tabular-nums tracking-wider">
					{formatCountdown(remainingSeconds)}
				</div>
				<p class="text-[11px] text-rose-600">
					Silakan tunggu hingga waktu kunci selesai untuk mencoba lagi.
				</p>
			</div>
		{:else}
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
				<p role="alert" class="text-center text-xs font-medium text-rose-600 mb-4">{error}</p>
			{:else}
				<p class="text-center text-xs text-stone-400 mb-4">4 – 6 digit angka</p>
			{/if}
		{/if}

		<!-- Keypad -->
		<div class="grid grid-cols-3 gap-2.5 mb-4" class:opacity-45={isLocked}>
			{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as digit}
				<button
					type="button"
					disabled={isLocked || loading}
					onclick={() => pressDigit(digit)}
					class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xl font-semibold text-stone-800 border border-stone-200/70 transition cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100"
				>
					{digit}
				</button>
			{/each}
			<button
				type="button"
				disabled={isLocked || loading}
				onclick={() => (pin = '')}
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xs font-semibold text-stone-500 border border-stone-200/70 transition cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100"
			>
				Hapus
			</button>
			<button
				type="button"
				disabled={isLocked || loading}
				onclick={() => pressDigit('0')}
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 text-xl font-semibold text-stone-800 border border-stone-200/70 transition cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100"
			>
				0
			</button>
			<button
				type="button"
				disabled={isLocked || loading}
				onclick={backspace}
				aria-label="Hapus satu angka"
				class="h-13 rounded-2xl bg-stone-50 hover:bg-stone-100 active:scale-95 flex items-center justify-center text-stone-600 border border-stone-200/70 transition cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100"
			>
				<Delete class="w-5 h-5" />
			</button>
		</div>

		<button
			type="button"
			disabled={pin.length < 4 || loading || isLocked}
			onclick={submit}
			class="w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-400 text-white font-semibold text-sm transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
		>
			{#if isLocked}
				Terkunci ({formatCountdown(remainingSeconds)})
			{:else if loading}
				Memeriksa...
			{:else}
				Buka Buku Kas
			{/if}
		</button>
	</div>
</div>
