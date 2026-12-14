export type PaymentMethod = 'cash' | 'bank_transfer' | 'qris' | 'credit' | 'partial';
export type SettlementMethod = 'cash' | 'bank_transfer' | 'qris';
export type WalletType = 'cash' | 'bank' | 'ewallet';
export type ReceivableStatus = 'unpaid' | 'partially_paid' | 'paid' | 'overdue' | 'void';
export type DueDatePreset = 'today' | 'tomorrow' | '3_days' | '7_days' | '14_days' | 'end_of_month' | 'custom' | 'none';
export type ExpenseKind = 'operational' | 'equity' | 'financing';
export type WalletTransactionType =
  | 'sale_payment'
  | 'debt_payment'
  | 'capital_in'
  | 'loan_in'
  | 'other_income'
  | 'expense'
  | 'prive_out'
  | 'loan_repayment'
  | 'transfer_in'
  | 'transfer_out'
  | 'reconciliation_adjustment'
  | 'sale_void_reversal'
  | 'expense_void_reversal';

export type InventoryItemType = 'filled_gallon' | 'empty_gallon';
export type InventoryMovementType =
  | 'sale'
  | 'return_empty'
  | 'add'
  | 'reduce'
  | 'damage'
  | 'loss'
  | 'correction'
  | 'void_reversal';

export type DeliveryStatus = 'pending' | 'processing' | 'on_delivery' | 'completed' | 'cancelled';

export interface Profile {
  id: string;
  owner_id: string;
  business_name: string;
  owner_name: string;
  phone: string;
  address: string;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  id: string;
  owner_id: string;
  default_price: number;
  cogs_per_gallon: number;
  reminder_enabled: boolean;
  reminder_time: string; // HH:mm WIB
  default_reminder_frequency: 'daily' | 'due_only';
  reminder_scope: 'all' | 'selected';
  currency: 'IDR';
  min_filled_stock: number;
  min_empty_stock: number;
  auto_deduct_filled: boolean;
  auto_add_empty_on_return: boolean;
  last_backup_at: string | null;
  is_demo_data?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  owner_id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  default_due_days: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  owner_id: string;
  name: string;
  price: number;
  unit: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Wallet {
  id: string;
  owner_id: string;
  name: string;
  type: WalletType;
  initial_balance: number;
  current_balance: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Sale {
  id: string;
  owner_id: string;
  invoice_number: string;
  customer_id: string | null;
  transaction_date: string;
  subtotal: number;
  discount: number;
  total_amount: number;
  paid_amount: number;
  payment_method: PaymentMethod;
  status: 'completed' | 'void';
  void_reason: string | null;
  voided_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id: string;
  owner_id: string;
  sale_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Payment {
  id: string;
  owner_id: string;
  customer_id: string | null;
  sale_id: string | null;
  wallet_id: string;
  payment_date: string;
  amount: number;
  payment_method: SettlementMethod;
  status: 'valid' | 'void';
  notes: string;
  created_at: string;
}

export interface PaymentAllocation {
  id: string;
  owner_id: string;
  payment_id: string;
  sale_id: string;
  receivable_id: string | null;
  allocated_amount: number;
  created_at: string;
}

export interface Receivable {
  id: string;
  owner_id: string;
  sale_id: string;
  customer_id: string;
  total_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  due_date: string | null; // YYYY-MM-DD or null
  reminder_enabled: boolean;
  status: ReceivableStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCategory {
  id: string;
  owner_id: string;
  name: string;
  kind: ExpenseKind;
  is_active: boolean;
  created_at: string;
}

export interface Expense {
  id: string;
  owner_id: string;
  category_id: string;
  wallet_id: string;
  amount: number;
  expense_date: string;
  description: string;
  receipt_url: string | null;
  status: 'valid' | 'void';
  created_at: string;
}

export interface WalletTransaction {
  id: string;
  owner_id: string;
  wallet_id: string;
  transaction_type: WalletTransactionType;
  direction: 'in' | 'out';
  reference_type: string;
  reference_id: string | null;
  amount: number;
  transaction_date: string;
  description: string;
  created_at: string;
}

export interface WalletTransfer {
  id: string;
  owner_id: string;
  source_wallet_id: string;
  destination_wallet_id: string;
  amount: number;
  transfer_date: string;
  notes: string;
  created_at: string;
}

export interface CashReconciliation {
  id: string;
  owner_id: string;
  wallet_id: string;
  app_balance: number;
  actual_balance: number;
  difference: number;
  notes: string;
  checked_at: string;
  created_at: string;
}

export interface InventoryItem {
  id: string;
  owner_id: string;
  item_type: InventoryItemType;
  initial_quantity: number;
  current_quantity: number;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  owner_id: string;
  inventory_id: string;
  movement_type: InventoryMovementType;
  quantity: number;
  reference_type: string;
  reference_id: string | null;
  notes: string;
  created_at: string;
}

export interface DeliveryOrder {
  id: string;
  owner_id: string;
  customer_id: string | null;
  customer_name: string;
  phone: string;
  address: string;
  quantity: number;
  delivery_date: string;
  delivery_fee: number;
  status: DeliveryStatus;
  notes: string;
  sale_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  owner_id: string;
  customer_id: string | null;
  receivable_id: string | null;
  notification_type: 'in_app' | 'web_push' | 'whatsapp_prepared' | 'system';
  title: string;
  message: string;
  scheduled_date: string | null; // YYYY-MM-DD
  sent_at: string | null;
  status: 'pending' | 'sent' | 'failed' | 'read';
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreference {
  id: string;
  owner_id: string;
  reminder_enabled: boolean;
  reminder_time: string;
  timezone: string;
  push_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  owner_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SyncLog {
  id: string;
  owner_id: string;
  device_id: string;
  operation_type: string;
  entity_type: string;
  entity_id: string | null;
  idempotency_key: string | null;
  sync_status: 'synced' | 'failed' | 'conflict';
  error_message: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  owner_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

export type SyncOperationType =
  | 'upsert_profile'
  | 'upsert_settings'
  | 'upsert_notification_pref'
  | 'upsert_customer'
  | 'upsert_product'
  | 'upsert_wallet'
  | 'create_sale'
  | 'edit_sale'
  | 'void_sale'
  | 'collect_debt_payment'
  | 'update_receivable'
  | 'record_expense'
  | 'record_wallet_income'
  | 'transfer_wallet'
  | 'cash_reconciliation'
  | 'adjust_inventory'
  | 'upsert_delivery';

export interface SyncQueueItem {
  id: string;
  owner_id: string;
  idempotency_key: string;
  operation_type: SyncOperationType;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';
  retry_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocalAuthRecord {
  id: string; // 'owner'
  owner_id: string;
  email: string;
  password_hash: string;
  password_salt: string;
  mode: 'local' | 'supabase';
  lock_enabled?: boolean;
  updated_at: string;
}

export interface DateRangeFilterState {
  preset: 'today' | 'week' | 'month' | 'custom';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}
