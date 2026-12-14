import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/dexieDb';

export function useProfile(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return null;
    return (await db.profiles.where('owner_id').equals(ownerId).first()) ?? null;
  }, [ownerId]);
}

export function useAppSettings(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return null;
    return (await db.app_settings.where('owner_id').equals(ownerId).first()) ?? null;
  }, [ownerId]);
}

export function useCustomers(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.customers.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [ownerId]);
}

export function useProducts(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.products.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function useWallets(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.wallets.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function useSales(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.sales.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
  }, [ownerId]);
}

export function useSaleItems(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.sale_items.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function usePayments(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.payments.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.payment_date.localeCompare(a.payment_date));
  }, [ownerId]);
}

export function useReceivables(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.receivables.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function useExpenseCategories(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.expense_categories.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function useExpenses(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.expenses.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.expense_date.localeCompare(a.expense_date));
  }, [ownerId]);
}

export function useWalletTransactions(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.wallet_transactions.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
  }, [ownerId]);
}

export function useInventory(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    return db.inventory.where('owner_id').equals(ownerId).toArray();
  }, [ownerId]);
}

export function useInventoryMovements(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.inventory_movements.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [ownerId]);
}

export function useDeliveryOrders(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.delivery_orders.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.delivery_date.localeCompare(a.delivery_date));
  }, [ownerId]);
}

export function useNotifications(ownerId?: string) {
  return useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.notifications.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [ownerId]);
}
