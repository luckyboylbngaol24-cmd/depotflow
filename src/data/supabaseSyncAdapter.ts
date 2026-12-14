import type { SyncQueueItem } from '../domain/types';
import { db } from './dexieDb';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export interface SyncDispatchResult {
  ok: boolean;
  conflict?: boolean;
  error?: string;
}

export interface SyncTransport {
  isReady(): boolean;
  dispatch(item: SyncQueueItem): Promise<SyncDispatchResult>;
  pullAll(ownerId: string): Promise<void>;
}

export const supabaseSyncTransport: SyncTransport = {
  isReady(): boolean {
    return isSupabaseConfigured && supabase !== null;
  },

  async dispatch(item: SyncQueueItem): Promise<SyncDispatchResult> {
    if (!supabase) {
      return { ok: false, error: 'Supabase belum dikonfigurasi pada .env' };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return { ok: false, error: 'Sesi login cloud tidak aktif' };
    }

    const p = item.payload;
    try {
      switch (item.operation_type) {
        case 'upsert_profile': {
          const { error } = await supabase.from('profiles').upsert(p, { onConflict: 'owner_id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_settings': {
          const { error } = await supabase.from('app_settings').upsert(p, { onConflict: 'owner_id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_notification_pref': {
          const { error } = await supabase.from('notification_preferences').upsert(p, { onConflict: 'owner_id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_customer': {
          const { error } = await supabase.from('customers').upsert(p, { onConflict: 'id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_product': {
          const { error } = await supabase.from('products').upsert(p, { onConflict: 'id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_wallet': {
          const { error } = await supabase.from('wallets').upsert(p, { onConflict: 'id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'upsert_delivery': {
          const { error } = await supabase.from('delivery_orders').upsert(p, { onConflict: 'id' });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'update_receivable': {
          const { error } = await supabase
            .from('receivables')
            .update({
              due_date: p.due_date ?? null,
              reminder_enabled: p.reminder_enabled,
              status: p.status,
              notes: p.notes ?? '',
              updated_at: p.updated_at,
            })
            .eq('id', item.entity_id);
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'create_sale': {
          const { error } = await supabase.rpc('rpc_create_sale', {
            p_idempotency_key: item.idempotency_key,
            p_sale_id: p.sale_id,
            p_invoice_number: p.invoice_number,
            p_customer_id: p.customer_id ?? null,
            p_transaction_date: p.transaction_date,
            p_discount: p.discount,
            p_payment_method: p.payment_method,
            p_paid_amount: p.paid_amount,
            p_wallet_id: p.wallet_id ?? null,
            p_due_date: p.due_date ?? null,
            p_reminder_enabled: p.reminder_enabled ?? true,
            p_notes: p.notes ?? '',
            p_items: p.items,
            p_deduct_filled: p.deduct_filled_stock ?? true,
            p_empty_returned: p.empty_returned_count ?? 0,
          });
          if (error) return { ok: false, conflict: error.code === '23505', error: error.message };
          return { ok: true };
        }
        case 'edit_sale': {
          const { error } = await supabase.rpc('rpc_edit_sale', {
            p_idempotency_key: item.idempotency_key,
            p_sale_id: p.sale_id,
            p_customer_id: p.customer_id ?? null,
            p_transaction_date: p.transaction_date,
            p_discount: p.discount,
            p_due_date: p.due_date ?? null,
            p_notes: p.notes ?? '',
            p_items: p.items,
            p_deduct_filled: p.deduct_filled_stock ?? true,
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'void_sale': {
          const { error } = await supabase.rpc('rpc_void_sale', {
            p_idempotency_key: item.idempotency_key,
            p_sale_id: p.sale_id,
            p_reason: p.reason,
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'collect_debt_payment': {
          const { error } = await supabase.rpc('rpc_collect_debt_payment', {
            p_idempotency_key: item.idempotency_key,
            p_payment_id: p.payment_id,
            p_customer_id: p.customer_id,
            p_wallet_id: p.wallet_id,
            p_payment_method: p.payment_method,
            p_payment_date: p.payment_date,
            p_amount: p.amount,
            p_notes: p.notes ?? '',
            p_allocations: p.allocations,
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'record_expense': {
          const { error } = await supabase.rpc('rpc_record_expense', {
            p_idempotency_key: item.idempotency_key,
            p_expense_id: p.expense_id,
            p_category_id: p.category_id,
            p_wallet_id: p.wallet_id,
            p_amount: p.amount,
            p_expense_date: p.expense_date,
            p_description: p.description ?? '',
            p_receipt_url: p.receipt_url ?? null,
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'record_wallet_income': {
          const { error } = await supabase.rpc('rpc_record_wallet_income', {
            p_idempotency_key: item.idempotency_key,
            p_tx_id: p.tx_id,
            p_wallet_id: p.wallet_id,
            p_transaction_type: p.transaction_type,
            p_amount: p.amount,
            p_transaction_date: p.transaction_date,
            p_description: p.description ?? '',
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'transfer_wallet': {
          const { error } = await supabase.rpc('rpc_transfer_wallet', {
            p_idempotency_key: item.idempotency_key,
            p_transfer_id: p.transfer_id,
            p_source_wallet_id: p.source_wallet_id,
            p_destination_wallet_id: p.destination_wallet_id,
            p_amount: p.amount,
            p_transfer_date: p.transfer_date,
            p_notes: p.notes ?? '',
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'cash_reconciliation': {
          const { error } = await supabase.rpc('rpc_cash_reconciliation', {
            p_idempotency_key: item.idempotency_key,
            p_reconciliation_id: p.reconciliation_id,
            p_wallet_id: p.wallet_id,
            p_actual_balance: p.actual_balance,
            p_notes: p.notes ?? '',
            p_checked_at: p.checked_at,
            p_apply_adjustment: p.apply_adjustment ?? false,
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        case 'adjust_inventory': {
          const { error } = await supabase.rpc('rpc_adjust_inventory', {
            p_idempotency_key: item.idempotency_key,
            p_inventory_id: p.inventory_id,
            p_movement_type: p.movement_type,
            p_delta: p.delta,
            p_notes: p.notes ?? '',
          });
          if (error) return { ok: false, error: error.message };
          return { ok: true };
        }
        default:
          return { ok: false, error: `Operasi sinkronisasi tidak dikenal: ${item.operation_type}` };
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  },

  async pullAll(ownerId: string): Promise<void> {
    if (!supabase) return;
    const [
      profiles,
      settings,
      customers,
      products,
      wallets,
      sales,
      saleItems,
      payments,
      allocations,
      receivables,
      categories,
      expenses,
      walletTxs,
      transfers,
      reconciliations,
      inventory,
      invMovements,
      deliveries,
      notifications,
      notifPrefs,
      auditLogs,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('owner_id', ownerId),
      supabase.from('app_settings').select('*').eq('owner_id', ownerId),
      supabase.from('customers').select('*').eq('owner_id', ownerId),
      supabase.from('products').select('*').eq('owner_id', ownerId),
      supabase.from('wallets').select('*').eq('owner_id', ownerId),
      supabase.from('sales').select('*').eq('owner_id', ownerId),
      supabase.from('sale_items').select('*').eq('owner_id', ownerId),
      supabase.from('payments').select('*').eq('owner_id', ownerId),
      supabase.from('payment_allocations').select('*').eq('owner_id', ownerId),
      supabase.from('receivables').select('*').eq('owner_id', ownerId),
      supabase.from('expense_categories').select('*').eq('owner_id', ownerId),
      supabase.from('expenses').select('*').eq('owner_id', ownerId),
      supabase.from('wallet_transactions').select('*').eq('owner_id', ownerId),
      supabase.from('wallet_transfers').select('*').eq('owner_id', ownerId),
      supabase.from('cash_reconciliations').select('*').eq('owner_id', ownerId),
      supabase.from('inventory').select('*').eq('owner_id', ownerId),
      supabase.from('inventory_movements').select('*').eq('owner_id', ownerId),
      supabase.from('delivery_orders').select('*').eq('owner_id', ownerId),
      supabase.from('notifications').select('*').eq('owner_id', ownerId),
      supabase.from('notification_preferences').select('*').eq('owner_id', ownerId),
      supabase.from('audit_logs').select('*').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(200),
    ]);

    await db.transaction('rw', db.tables, async () => {
      if (profiles.data?.length) await db.profiles.bulkPut(profiles.data);
      if (settings.data?.length) await db.app_settings.bulkPut(settings.data);
      if (customers.data?.length) await db.customers.bulkPut(customers.data);
      if (products.data?.length) await db.products.bulkPut(products.data);
      if (wallets.data?.length) await db.wallets.bulkPut(wallets.data);
      if (sales.data?.length) await db.sales.bulkPut(sales.data);
      if (saleItems.data?.length) await db.sale_items.bulkPut(saleItems.data);
      if (payments.data?.length) await db.payments.bulkPut(payments.data);
      if (allocations.data?.length) await db.payment_allocations.bulkPut(allocations.data);
      if (receivables.data?.length) await db.receivables.bulkPut(receivables.data);
      if (categories.data?.length) await db.expense_categories.bulkPut(categories.data);
      if (expenses.data?.length) await db.expenses.bulkPut(expenses.data);
      if (walletTxs.data?.length) await db.wallet_transactions.bulkPut(walletTxs.data);
      if (transfers.data?.length) await db.wallet_transfers.bulkPut(transfers.data);
      if (reconciliations.data?.length) await db.cash_reconciliations.bulkPut(reconciliations.data);
      if (inventory.data?.length) await db.inventory.bulkPut(inventory.data);
      if (invMovements.data?.length) await db.inventory_movements.bulkPut(invMovements.data);
      if (deliveries.data?.length) await db.delivery_orders.bulkPut(deliveries.data);
      if (notifications.data?.length) await db.notifications.bulkPut(notifications.data);
      if (notifPrefs.data?.length) await db.notification_preferences.bulkPut(notifPrefs.data);
      if (auditLogs.data?.length) await db.audit_logs.bulkPut(auditLogs.data);
    });
  },
};
