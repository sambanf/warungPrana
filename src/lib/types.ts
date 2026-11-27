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
	created_at: string;
	updated_at: string;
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
	tx_count: number;
	total_amount: number;
	last_date: string | null;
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
	customers: { name: string; preferred_channel: string; notes: string }[];
	items: { name: string; category: string; last_price: number }[];
}
