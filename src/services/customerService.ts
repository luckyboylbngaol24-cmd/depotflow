import { db } from '../data/dexieDb';
import type { Customer } from '../domain/types';
import { customerSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export interface CustomerWithMetrics extends Customer {
  totalTransactions: number;
  totalPurchases: number;
  totalPayments: number;
  outstandingBalance: number;
}

export async function createCustomer(
  ownerId: string,
  input: {
    name: string;
    phone?: string;
    address?: string;
    notes?: string;
    default_due_days?: number | null;
    is_active?: boolean;
  },
): Promise<Customer> {
  const parsed = customerSchema.parse(input);
  const now = new Date().toISOString();
  const customer: Customer = {
    id: generateUUID(),
    owner_id: ownerId,
    name: parsed.name,
    phone: parsed.phone,
    address: parsed.address,
    notes: parsed.notes,
    default_due_days: parsed.default_due_days ?? null,
    is_active: parsed.is_active,
    created_at: now,
    updated_at: now,
  };

  await db.customers.put(customer);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_customer',
    entityType: 'customer',
    entityId: customer.id,
    payload: customer as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return customer;
}

export async function updateCustomer(
  ownerId: string,
  customerId: string,
  input: {
    name: string;
    phone?: string;
    address?: string;
    notes?: string;
    default_due_days?: number | null;
    is_active?: boolean;
  },
): Promise<Customer> {
  const existing = await db.customers.get(customerId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Pelanggan tidak ditemukan.');
  }
  const parsed = customerSchema.parse(input);
  const updated: Customer = {
    ...existing,
    name: parsed.name,
    phone: parsed.phone,
    address: parsed.address,
    notes: parsed.notes,
    default_due_days: parsed.default_due_days ?? null,
    is_active: parsed.is_active,
    updated_at: new Date().toISOString(),
  };

  await db.customers.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_customer',
    entityType: 'customer',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}

export async function toggleCustomerActive(ownerId: string, customerId: string, isActive: boolean): Promise<void> {
  const existing = await db.customers.get(customerId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Pelanggan tidak ditemukan.');
  }
  if (!isActive) {
    const unpaid = await db.receivables
      .where('customer_id')
      .equals(customerId)
      .filter((r) => r.status !== 'paid' && r.status !== 'void' && r.outstanding_amount > 0)
      .count();
    if (unpaid > 0) {
      throw new Error('Pelanggan masih memiliki tagihan yang belum lunas. Selesaikan piutang sebelum menonaktifkan.');
    }
  }
  const updated: Customer = {
    ...existing,
    is_active: isActive,
    updated_at: new Date().toISOString(),
  };
  await db.customers.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_customer',
    entityType: 'customer',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
}

export async function deleteCustomerIfUnused(ownerId: string, customerId: string): Promise<void> {
  const existing = await db.customers.get(customerId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Pelanggan tidak ditemukan.');
  }
  const salesCount = await db.sales.where('customer_id').equals(customerId).count();
  const paymentsCount = await db.payments.where('customer_id').equals(customerId).count();
  if (salesCount > 0 || paymentsCount > 0) {
    throw new Error('Pelanggan memiliki riwayat transaksi. Gunakan Nonaktifkan agar catatan keuangan tetap akurat.');
  }
  await db.customers.delete(customerId);
}

export async function getCustomersWithMetrics(ownerId: string): Promise<CustomerWithMetrics[]> {
  const [customers, sales, payments, receivables] = await Promise.all([
    db.customers.where('owner_id').equals(ownerId).toArray(),
    db.sales.where('owner_id').equals(ownerId).toArray(),
    db.payments.where('owner_id').equals(ownerId).toArray(),
    db.receivables.where('owner_id').equals(ownerId).toArray(),
  ]);

  return customers.map((c) => {
    const cSales = sales.filter((s) => s.customer_id === c.id && s.status === 'completed');
    const cPays = payments.filter((p) => p.customer_id === c.id && p.status === 'valid');
    const cRecs = receivables.filter(
      (r) => r.customer_id === c.id && (r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue'),
    );

    return {
      ...c,
      totalTransactions: cSales.length,
      totalPurchases: cSales.reduce((s, x) => s + toRupiahInt(x.total_amount), 0),
      totalPayments: cPays.reduce((s, x) => s + toRupiahInt(x.amount), 0),
      outstandingBalance: cRecs.reduce((s, x) => s + toRupiahInt(x.outstanding_amount), 0),
    };
  });
}
