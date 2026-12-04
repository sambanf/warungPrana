<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { appStore } from '$lib/stores.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import PinGate from '$lib/components/PinGate.svelte';
	import TransactionModal from '$lib/components/TransactionModal.svelte';
	import {
		BookOpen,
		BarChart3,
		Users,
		Settings,
		Plus,
		Store,
		Lock,
		ListChecks
	} from 'lucide-svelte';

	let { data, children } = $props();
	let unlocked = $state(true);

	$effect(() => {
		unlocked = data.authenticated;
	});

	onMount(() => {
		if (unlocked) {
			appStore.loadBootstrap();
		}
	});

	async function handleUnlocked() {
		unlocked = true;
		await appStore.loadBootstrap();
		appStore.triggerRefresh();
	}

	async function handleLockNow() {
		await fetch('/api/auth', { method: 'DELETE' });
		unlocked = false;
	}

	const navItems = [
		{ href: '/', label: 'Buku Kas', icon: BookOpen },
		{ href: '/laporan', label: 'Laporan', icon: BarChart3 },
		{ href: '/cek-transfer', label: 'Cek Transfer', icon: ListChecks },
		{ href: '/master', label: 'Pelanggan', icon: Users },
		{ href: '/pengaturan', label: 'Pengaturan', icon: Settings }
	];

	function isActive(href: string) {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}
</script>

<Toast />

{#if !unlocked}
	<PinGate shopName={data.shopName} initialLock={data.pinLock} onUnlocked={handleUnlocked} />
{:else}
	<div class="min-h-screen flex bg-stone-50">
		<!-- Desktop Sidebar -->
		<aside class="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-stone-200/80 z-30">
			<div class="p-5 border-b border-stone-100">
				<div class="flex items-center gap-3">
					<div class="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-sm">
						<Store class="w-5 h-5" />
					</div>
					<div class="min-w-0">
						<h1 class="font-bold text-stone-900 truncate text-base leading-tight">
							{appStore.settings.shop_name}
						</h1>
						<p class="text-[11px] text-stone-500 font-medium">Buku Kas & Transferan</p>
					</div>
				</div>

				<button
					type="button"
					onclick={() => appStore.openNewTx('IN')}
					class="mt-4 w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
				>
					<Plus class="w-4 h-4 stroke-[2.5]" />
					Catat Transaksi
				</button>
			</div>

			<nav class="flex-1 p-3 space-y-1">
				{#each navItems as item}
					{@const Icon = item.icon}
					<a
						href={item.href}
						class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition
						{isActive(item.href)
							? 'bg-teal-50 text-teal-800'
							: 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'}"
					>
						<Icon class="w-4.5 h-4.5 {isActive(item.href) ? 'text-teal-700' : 'text-stone-400'}" />
						{item.label}
					</a>
				{/each}
			</nav>

			{#if appStore.settings.has_pin}
				<div class="p-3 border-t border-stone-100">
					<button
						type="button"
						onclick={handleLockNow}
						class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition cursor-pointer"
					>
						<Lock class="w-3.5 h-3.5" />
						Kunci Aplikasi
					</button>
				</div>
			{/if}
		</aside>

		<!-- Main Content -->
		<div class="flex-1 lg:pl-64 flex flex-col min-w-0">
			<!-- Mobile Top Bar -->
			<header class="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200/80 px-4 h-14 flex items-center justify-between">
				<div class="flex items-center gap-2.5 min-w-0">
					<div class="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center">
						<Store class="w-4 h-4" />
					</div>
					<span class="font-bold text-stone-900 truncate text-sm">
						{appStore.settings.shop_name}
					</span>
				</div>
				<div class="flex items-center gap-2">
					<a
						href="/pengaturan"
						title="Pengaturan"
						aria-label="Pengaturan"
						class="w-9 h-9 rounded-xl flex items-center justify-center
						{isActive('/pengaturan') ? 'bg-teal-50 text-teal-700' : 'bg-stone-100 text-stone-600'}"
					>
						<Settings class="w-4 h-4" />
					</a>
					{#if appStore.settings.has_pin}
						<button
							type="button"
							onclick={handleLockNow}
							title="Kunci Aplikasi"
							class="w-9 h-9 rounded-xl bg-stone-100 text-stone-600 flex items-center justify-center cursor-pointer"
						>
							<Lock class="w-4 h-4" />
						</button>
					{/if}
				</div>
			</header>

			<main class="flex-1 pb-24 lg:pb-10">
				{@render children()}
			</main>
		</div>

		<!-- Mobile Bottom Navigation -->
		<nav class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-stone-200 px-2 pb-[env(safe-area-inset-bottom)]">
			<div class="grid grid-cols-5 items-center h-16 max-w-md mx-auto">
				{#each navItems.slice(0, 2) as item}
					{@const Icon = item.icon}
					<a
						href={item.href}
						class="flex flex-col items-center justify-center gap-0.5 py-1
						{isActive(item.href) ? 'text-teal-700' : 'text-stone-400'}"
					>
						<Icon class="w-5 h-5" />
						<span class="text-[10px] font-semibold">{item.label}</span>
					</a>
				{/each}

				<!-- Center Floating + Button -->
				<div class="flex justify-center -mt-6">
					<button
						type="button"
						onclick={() => appStore.openNewTx('IN')}
						aria-label="Catat transaksi baru"
						class="w-14 h-14 rounded-2xl bg-teal-700 hover:bg-teal-800 active:scale-95 text-white shadow-lg shadow-teal-700/30 flex items-center justify-center transition cursor-pointer"
					>
						<Plus class="w-7 h-7 stroke-[2.5]" />
					</button>
				</div>

				{#each navItems.slice(2, 4) as item}
					{@const Icon = item.icon}
					<a
						href={item.href}
						class="flex flex-col items-center justify-center gap-0.5 py-1
						{isActive(item.href) ? 'text-teal-700' : 'text-stone-400'}"
					>
						<Icon class="w-5 h-5" />
						<span class="text-[10px] font-semibold">{item.label}</span>
					</a>
				{/each}
			</div>
		</nav>
	</div>

	<TransactionModal />
{/if}
