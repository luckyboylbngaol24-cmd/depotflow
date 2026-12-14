import Dexie, { type EntityTable } from 'dexie';
import type {
  AppNotification,
  AppSettings,
  AuditLog,
  CashReconciliation,
  Customer,
  DeliveryOrder,
  Expense,
  ExpenseCategory,
  InventoryItem,
  InventoryMovement,
  LocalAuthRecord,
  NotificationPreference,
  Payment,
  PaymentAllocation,
  Product,
  Profile,
  PushSubscriptionRecord,
  Receivable,
  Sale,
  SaleItem,
  SyncLog,
  SyncQueueItem,
  Wallet,
  WalletTransaction,
  WalletTransfer,
} from '../domain/types';

export interface IdempotencyRecord {
  idempotency_key: string;
  operation_type: string;
  result_id: string;
  created_at: string;
}

class DepotFlowDB extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  app_settings!: EntityTable<AppSettings, 'id'>;
  customers!: EntityTable<Customer, 'id'>;
  products!: EntityTable<Product, 'id'>;
  wallets!: EntityTable<Wallet, 'id'>;
  sales!: EntityTable<Sale, 'id'>;
  sale_items!: EntityTable<SaleItem, 'id'>;
  payments!: EntityTable<Payment, 'id'>;
  payment_allocations!: EntityTable<PaymentAllocation, 'id'>;
  receivables!: EntityTable<Receivable, 'id'>;
  expense_categories!: EntityTable<ExpenseCategory, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  wallet_transactions!: EntityTable<WalletTransaction, 'id'>;
  wallet_transfers!: EntityTable<WalletTransfer, 'id'>;
  cash_reconciliations!: EntityTable<CashReconciliation, 'id'>;
  inventory!: EntityTable<InventoryItem, 'id'>;
  inventory_movements!: EntityTable<InventoryMovement, 'id'>;
  delivery_orders!: EntityTable<DeliveryOrder, 'id'>;
  notifications!: EntityTable<AppNotification, 'id'>;
  notification_preferences!: EntityTable<NotificationPreference, 'id'>;
  push_subscriptions!: EntityTable<PushSubscriptionRecord, 'id'>;
  sync_logs!: EntityTable<SyncLog, 'id'>;
  audit_logs!: EntityTable<AuditLog, 'id'>;
  sync_queue!: EntityTable<SyncQueueItem, 'id'>;
  local_auth!: EntityTable<LocalAuthRecord, 'id'>;
  idempotency_records!: EntityTable<IdempotencyRecord, 'idempotency_key'>;

  constructor() {
    super('DepotFlowDB');
    this.version(1).stores({
      profiles: 'id, owner_id',
      app_settings: 'id, owner_id',
      customers: 'id, owner_id, name, is_active',
      products: 'id, owner_id, is_active',
      wallets: 'id, owner_id, type, is_active',
      sales: 'id, owner_id, invoice_number, customer_id, transaction_date, status',
      sale_items: 'id, owner_id, sale_id, product_id',
      payments: 'id, owner_id, customer_id, sale_id, wallet_id, payment_date, status',
      payment_allocations: 'id, owner_id, payment_id, sale_id, receivable_id',
      receivables: 'id, owner_id, sale_id, customer_id, due_date, status',
      expense_categories: 'id, owner_id, kind, is_active',
      expenses: 'id, owner_id, category_id, wallet_id, expense_date, status',
      wallet_transactions: 'id, owner_id, wallet_id, transaction_type, reference_id, transaction_date',
      wallet_transfers: 'id, owner_id, source_wallet_id, destination_wallet_id, transfer_date',
      cash_reconciliations: 'id, owner_id, wallet_id, checked_at',
      inventory: 'id, owner_id, item_type',
      inventory_movements: 'id, owner_id, inventory_id, movement_type, reference_id, created_at',
      delivery_orders: 'id, owner_id, customer_id, delivery_date, status',
      notifications: 'id, owner_id, customer_id, receivable_id, scheduled_date, status, created_at',
      notification_preferences: 'id, owner_id',
      push_subscriptions: 'id, owner_id, endpoint, is_active',
      sync_logs: 'id, owner_id, sync_status, created_at',
      audit_logs: 'id, owner_id, entity_type, entity_id, created_at',
      sync_queue: 'id, owner_id, idempotency_key, status, created_at',
      local_auth: 'id, owner_id, email',
      idempotency_records: 'idempotency_key, operation_type, created_at',
    });
  }
}

export const db = new DepotFlowDB();

export async function clearAllDepotTables(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}
