import type {
  AppSettings,
  ExpenseCategory,
  InventoryItem,
  NotificationPreference,
  Product,
  Profile,
  Wallet,
} from '../domain/types';
import { generateUUID } from '../lib/crypto';

export function buildDefaultProfile(params: {
  ownerId: string;
  businessName: string;
  ownerName: string;
  phone?: string;
  address?: string;
}): Profile {
  const now = new Date().toISOString();
  return {
    id: generateUUID(),
    owner_id: params.ownerId,
    business_name: params.businessName,
    owner_name: params.ownerName,
    phone: params.phone ?? '',
    address: params.address ?? '',
    timezone: 'Asia/Jakarta',
    created_at: now,
    updated_at: now,
  };
}

export function buildDefaultSettings(params: {
  ownerId: string;
  defaultPrice?: number;
  isDemoData?: boolean;
  trackStock?: boolean;
}): AppSettings {
  const now = new Date().toISOString();
  const trackStock = params.trackStock ?? false;
  return {
    id: generateUUID(),
    owner_id: params.ownerId,
    default_price: params.defaultPrice ?? 5000,
    cogs_per_gallon: 0,
    reminder_enabled: true,
    reminder_time: '09:00',
    default_reminder_frequency: 'daily',
    reminder_scope: 'all',
    currency: 'IDR',
    min_filled_stock: 10,
    min_empty_stock: 5,
    auto_deduct_filled: trackStock,
    auto_add_empty_on_return: trackStock,
    last_backup_at: null,
    is_demo_data: params.isDemoData ?? false,
    created_at: now,
    updated_at: now,
  };
}

export function buildDefaultNotificationPref(ownerId: string): NotificationPreference {
  const now = new Date().toISOString();
  return {
    id: generateUUID(),
    owner_id: ownerId,
    reminder_enabled: true,
    reminder_time: '09:00',
    timezone: 'Asia/Jakarta',
    push_enabled: false,
    created_at: now,
    updated_at: now,
  };
}

export function buildDefaultProducts(ownerId: string, defaultPrice = 5000): Product[] {
  const now = new Date().toISOString();
  return [
    {
      id: generateUUID(),
      owner_id: ownerId,
      name: 'Air Isi Ulang',
      price: defaultPrice,
      unit: 'galon',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function buildDefaultWallets(
  ownerId: string,
  balances?: { cash?: number; bank?: number; ewallet?: number },
): Wallet[] {
  const now = new Date().toISOString();
  const cash = Math.round(balances?.cash ?? 0);
  const bank = Math.round(balances?.bank ?? 0);
  const ewallet = Math.round(balances?.ewallet ?? 0);
  return [
    {
      id: generateUUID(),
      owner_id: ownerId,
      name: 'Kas Tunai',
      type: 'cash',
      initial_balance: cash,
      current_balance: cash,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: generateUUID(),
      owner_id: ownerId,
      name: 'Rekening Bank',
      type: 'bank',
      initial_balance: bank,
      current_balance: bank,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: generateUUID(),
      owner_id: ownerId,
      name: 'E-Wallet / QRIS',
      type: 'ewallet',
      initial_balance: ewallet,
      current_balance: ewallet,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function buildDefaultInventory(
  ownerId: string,
  initial?: { filled?: number; empty?: number },
): InventoryItem[] {
  const now = new Date().toISOString();
  const filled = Math.max(0, Math.round(initial?.filled ?? 0));
  const empty = Math.max(0, Math.round(initial?.empty ?? 0));
  return [
    {
      id: generateUUID(),
      owner_id: ownerId,
      item_type: 'filled_gallon',
      initial_quantity: filled,
      current_quantity: filled,
      updated_at: now,
    },
    {
      id: generateUUID(),
      owner_id: ownerId,
      item_type: 'empty_gallon',
      initial_quantity: empty,
      current_quantity: empty,
      updated_at: now,
    },
  ];
}

export function buildDefaultExpenseCategories(ownerId: string): ExpenseCategory[] {
  const now = new Date().toISOString();
  const defs: Array<{ name: string; kind: ExpenseCategory['kind'] }> = [
    { name: 'Bensin', kind: 'operational' },
    { name: 'Listrik', kind: 'operational' },
    { name: 'Air Baku', kind: 'operational' },
    { name: 'Maintenance Filter', kind: 'operational' },
    { name: 'Pembelian Galon Baru', kind: 'operational' },
    { name: 'Tutup Galon', kind: 'operational' },
    { name: 'Perawatan Mesin', kind: 'operational' },
    { name: 'Gaji', kind: 'operational' },
    { name: 'Pengiriman', kind: 'operational' },
    { name: 'Pembelian Perlengkapan', kind: 'operational' },
    { name: 'Biaya Lainnya', kind: 'operational' },
    { name: 'Pengambilan Pribadi / Prive', kind: 'equity' },
    { name: 'Pembayaran Pinjaman', kind: 'financing' },
  ];
  return defs.map((d) => ({
    id: generateUUID(),
    owner_id: ownerId,
    name: d.name,
    kind: d.kind,
    is_active: true,
    created_at: now,
  }));
}
