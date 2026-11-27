import type { AppSettings, CatalogItemWithStats, CustomerWithStats, Transaction } from './types';

export interface ToastItem {
	id: number;
	message: string;
	kind: 'success' | 'error' | 'info';
}

class AppStore {
	settings = $state<AppSettings>({
		shop_name: 'Warung Prana',
		opening_balance: 0,
		opening_configured: false,
		payment_channels: ['BCA', 'DANA', 'QRIS', 'Tunai'],
		expense_categories: [
			'Plastik & Kemasan',
			'Bahan Kue & Masak',
			'Minuman & Air',
			'Tissue & Kebersihan',
			'Perlengkapan Toko',
			'Operasional',
			'Lainnya'
		],
		has_pin: false,
		pin_from_env: false
	});

	customers = $state<CustomerWithStats[]>([]);
	items = $state<CatalogItemWithStats[]>([]);
	toasts = $state<ToastItem[]>([]);
	refreshCounter = $state(0);

	// Transaction Modal State
	modalOpen = $state(false);
	modalDefaultType = $state<'IN' | 'OUT'>('IN');
	modalDefaultDate = $state<string>('');
	editingTx = $state<Transaction | null>(null);

	private nextToastId = 1;

	notify(message: string, kind: 'success' | 'error' | 'info' = 'success') {
		const id = this.nextToastId++;
		this.toasts = [...this.toasts, { id, message, kind }];
		setTimeout(() => {
			this.toasts = this.toasts.filter((t) => t.id !== id);
		}, 3200);
	}

	triggerRefresh() {
		this.refreshCounter++;
	}

	openNewTx(type: 'IN' | 'OUT' = 'IN', defaultDate = '') {
		this.editingTx = null;
		this.modalDefaultType = type;
		this.modalDefaultDate = defaultDate;
		this.modalOpen = true;
	}

	openEditTx(tx: Transaction) {
		this.editingTx = tx;
		this.modalDefaultType = tx.type;
		this.modalDefaultDate = tx.date;
		this.modalOpen = true;
	}

	closeModal() {
		this.modalOpen = false;
		this.editingTx = null;
	}

	async loadBootstrap() {
		try {
			const [sRes, cRes, iRes] = await Promise.all([
				fetch('/api/settings'),
				fetch('/api/customers'),
				fetch('/api/items')
			]);
			if (sRes.ok) this.settings = await sRes.json();
			if (cRes.ok) this.customers = await cRes.json();
			if (iRes.ok) this.items = await iRes.json();
		} catch {
			// Ignore on offline/auth error
		}
	}

	async reloadMaster() {
		try {
			const [cRes, iRes] = await Promise.all([fetch('/api/customers'), fetch('/api/items')]);
			if (cRes.ok) this.customers = await cRes.json();
			if (iRes.ok) this.items = await iRes.json();
		} catch {
			// ignore
		}
	}
}

export const appStore = new AppStore();
