export type TransactionType = 'IN' | 'OUT';

export interface Transaction {
	id: number;
	date: string; // YYYY-MM-DD
	type: TransactionType;
	channel: string; // IN: BCA, DANA, QRIS, Tunai | OUT: PAYOUT, BARANG
	category: string; // OUT/BARANG: Plastik & Kemasan, etc. | OUT/PAYOUT: Payout Kas | IN: ''
	description: string; // Item name or customer name / detail
	customer_name: string; // Normalized customer name for IN
	amount: number; // Positive integer IDR
	notes: string;
	checked_at?: string | null; // ISO time it was ticked as found in the real bank / e-wallet history
	created_at: string;
	updated_at: string;
}

export interface TransferCheckChannel {
	channel: string;
	count: number;
	amount: number;
	checked_count: number;
	checked_amount: number;
}

export interface TransferCheckResponse {
	month: string;
	kind: 'IN' | 'PAYOUT';
	channels: TransferCheckChannel[];
	totals: Omit<TransferCheckChannel, 'channel'>;
	transactions: Transaction[];
}

export interface TransactionWithBalance extends Transaction {
	running_balance: number;
}

export interface AppSettings {
	shop_name: string;
	opening_balance: number;
	opening_configured: boolean;
	payment_channels: string[];
	expense_categories: string[];
	has_pin: boolean;
	pin_from_env: boolean;
}

export interface MonthSummary {
	month: string; // YYYY-MM
	opening_balance: number;
	total_in: number;
	total_out: number;
	net: number;
	closing_balance: number;
	in_by_channel: Record<string, number>;
	out_payout: number;
	out_barang: number;
	tx_count: number;
}

export interface MonthLedgerResponse {
	month: string;
	summary: MonthSummary;
	transactions: TransactionWithBalance[];
	total_transactions_all_time: number;
}

export interface CustomerWithStats {
	id: number;
	name: string;
	preferred_channel: string;
	notes: string;
	phone: string; // No. HP / WhatsApp
	address: string;
	area: string; // Area / kompleks / kos
	account_name: string; // Name shown in bank / e-wallet mutasi
	tx_count: number;
	total_amount: number;
	year_amount: number; // current calendar year
	month_amount: number; // current calendar month
	first_date: string | null;
	last_date: string | null;
}

export interface CustomerDetailResponse {
	customer: CustomerWithStats;
	years: { year: string; count: number; amount: number }[];
	months: { month: string; count: number; amount: number }[]; // 12 entries when a year is selected
	filter: { year: string; month: string };
	period: { count: number; amount: number; by_channel: { label: string; count: number; amount: number }[] };
	transactions: Transaction[];
}

export interface CatalogItemWithStats {
	id: number;
	name: string;
	category: string;
	last_price: number;
	tx_count: number;
	total_spent: number;
	last_date: string | null;
}

export interface YearlyMonthRow {
	month: string; // YYYY-MM
	month_num: number; // 1..12
	opening_balance: number;
	total_in: number;
	total_out: number;
	net: number;
	closing_balance: number;
	out_payout: number;
	out_barang: number;
	tx_count: number;
}

export interface DailyCashflowRow {
	day: number;
	date: string;
	total_in: number;
	total_out: number;
	end_balance: number;
}

export interface BreakdownItem {
	label: string;
	amount: number;
	count: number;
}

export interface TopCustomerRow {
	name: string;
	total_amount: number;
	tx_count: number;
	preferred_channel: string;
}

export interface ReportResponse {
	year: number;
	month: string;
	year_totals: {
		opening_balance: number;
		total_in: number;
		total_out: number;
		net: number;
		closing_balance: number;
		out_payout: number;
		out_barang: number;
		tx_count: number;
	};
	yearly_months: YearlyMonthRow[];
	daily_cashflow: DailyCashflowRow[];
	month_in_by_channel: BreakdownItem[];
	year_in_by_channel: BreakdownItem[];
	month_out_by_category: BreakdownItem[];
	year_out_by_category: BreakdownItem[];
	top_customers_month: TopCustomerRow[];
	top_customers_year: TopCustomerRow[];
}

export type InputLogAction = 'CREATE' | 'UPDATE' | 'DELETE';

export interface InputLogEntry {
	id: number;
	action: InputLogAction;
	transaction_id: number | null;
	tx_date: string;
	tx_type: TransactionType;
	channel: string;
	description: string;
	amount: number;
	details: string;
	created_at: string;
}

export interface RecentInputsResponse {
	transactions: Transaction[];
	total_transactions: number;
	logs: InputLogEntry[];
	total_logs: number;
}

export interface BackupPayload {
	version: number;
	exported_at: string;
	app: string;
	settings: {
		shop_name: string;
		opening_balance: number;
		opening_configured: boolean;
		payment_channels: string[];
		expense_categories: string[];
	};
	transactions: Omit<Transaction, 'id'>[];
	customers: {
		name: string;
		preferred_channel: string;
		notes: string;
		phone?: string;
		address?: string;
		area?: string;
		account_name?: string;
	}[];
	items: { name: string; category: string; last_price: number }[];
}
