import { db } from '../data/dexieDb';
import { computeReceivableStatus } from '../domain/reminders';
import type { Payment, Receivable, SettlementMethod } from '../domain/types';
import { debtPaymentSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toWibDateKey } from '../lib/date';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export interface AllocationInput {
  receivable_id: string;
  amount: number;
}

export interface CollectDebtPaymentInput {
  customer_id: string;
  wallet_id: string;
  payment_method: SettlementMethod;
  payment_date: string;
  amount: number;
  notes?: string;
  allocations: AllocationInput[];
  idempotency_key?: string;
}

/**
 * Alokasi pembayaran otomatis (FIFO: jatuh tempo terlama / tagihan terlama dahulu)
 */
export function allocateAmountFIFO(receivables: Receivable[], totalAmount: number): AllocationInput[] {
  let remaining = toRupiahInt(totalAmount);
  const sorted = [...receivables]
    .filter((r) => r.status !== 'paid' && r.status !== 'void' && r.outstanding_amount > 0)
    .sort((a, b) => {
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date && !b.due_date) return -1;
      if (!a.due_date && b.due_date) return 1;
      return a.created_at.localeCompare(b.created_at);
    });

  const allocations: AllocationInput[] = [];
  for (const rec of sorted) {
    if (remaining <= 0) break;
    const alloc = Math.min(remaining, toRupiahInt(rec.outstanding_amount));
    if (alloc > 0) {
      allocations.push({ receivable_id: rec.id, amount: alloc });
      remaining -= alloc;
    }
  }
  return allocations;
}

/**
 * Pembayaran piutang (1 atau banyak tagihan sekaligus).
 * ATURAN KETAT: Pelunasan piutang HANYA menambah saldo wallet dan mengurangi piutang.
 * TIDAK BOLEH menambah omzet penjualan!
 */
export async function collectDebtPayment(
  ownerId: string,
  rawInput: CollectDebtPaymentInput,
): Promise<Payment> {
  const parsed = debtPaymentSchema.parse({
    ...rawInput,
    amount: toRupiahInt(rawInput.amount),
    allocations: rawInput.allocations.map((a) => ({
      receivable_id: a.receivable_id,
      amount: toRupiahInt(a.amount),
    })),
  });

  const idempotencyKey = rawInput.idempotency_key ?? generateUUID();
  const existingIdem = await db.idempotency_records.get(idempotencyKey);
  if (existingIdem) {
    const existingPayment = await db.payments.get(existingIdem.result_id);
    if (existingPayment) return existingPayment;
  }

  const now = new Date().toISOString();
  const paymentId = generateUUID();

  const payment: Payment = {
    id: paymentId,
    owner_id: ownerId,
    customer_id: parsed.customer_id,
    sale_id: null, // Membedakan pelunasan piutang dari pembayaran saat penjualan baru
    wallet_id: parsed.wallet_id,
    payment_date: parsed.payment_date,
    amount: parsed.amount,
    payment_method: parsed.payment_method,
    status: 'valid',
    notes: parsed.notes || 'Pelunasan piutang',
    created_at: now,
  };

  await db.transaction(
    'rw',
    [
      db.payments,
      db.payment_allocations,
      db.receivables,
      db.sales,
      db.wallets,
      db.wallet_transactions,
      db.audit_logs,
      db.sync_queue,
      db.idempotency_records,
    ],
    async () => {
      const wallet = await db.wallets.get(parsed.wallet_id);
      if (!wallet || wallet.owner_id !== ownerId || !wallet.is_active) {
        throw new Error('Wallet penerima tidak ditemukan atau nonaktif.');
      }

      for (const alloc of parsed.allocations) {
        const rec = await db.receivables.get(alloc.receivable_id);
        if (!rec || rec.owner_id !== ownerId) {
          throw new Error('Tagihan piutang tidak ditemukan.');
        }
        if (rec.customer_id !== parsed.customer_id) {
          throw new Error('Tagihan tidak sesuai dengan pelanggan yang dipilih.');
        }
        if (rec.status === 'paid' || rec.status === 'void') {
          throw new Error('Tagihan ini sudah lunas atau dibatalkan.');
        }
        if (alloc.amount > toRupiahInt(rec.outstanding_amount)) {
          throw new Error(
            `Nominal alokasi (${alloc.amount}) melebihi sisa tagihan (${rec.outstanding_amount}).`,
          );
        }

        const nextPaid = toRupiahInt(rec.paid_amount) + alloc.amount;
        const nextOutstanding = toRupiahInt(rec.outstanding_amount) - alloc.amount;
        const nextStatus = computeReceivableStatus(nextOutstanding, nextPaid, rec.due_date, toWibDateKey());

        await db.receivables.update(rec.id, {
          paid_amount: nextPaid,
          outstanding_amount: nextOutstanding,
          status: nextStatus,
          // Pengingat otomatis berhenti saat tagihan lunas
          reminder_enabled: nextOutstanding === 0 ? false : rec.reminder_enabled,
          updated_at: now,
        });

        const sale = await db.sales.get(rec.sale_id);
        if (sale) {
          await db.sales.update(sale.id, {
            paid_amount: toRupiahInt(sale.paid_amount) + alloc.amount,
            updated_at: now,
          });
        }

        await db.payment_allocations.put({
          id: generateUUID(),
          owner_id: ownerId,
          payment_id: paymentId,
          sale_id: rec.sale_id,
          receivable_id: rec.id,
          allocated_amount: alloc.amount,
          created_at: now,
        });
      }

      await db.payments.put(payment);
      await db.wallets.update(wallet.id, {
        current_balance: toRupiahInt(wallet.current_balance) + parsed.amount,
        updated_at: now,
      });

      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: wallet.id,
        transaction_type: 'debt_payment',
        direction: 'in',
        reference_type: 'payment',
        reference_id: paymentId,
        amount: parsed.amount,
        transaction_date: parsed.payment_date,
        description: parsed.notes || 'Pembayaran piutang pelanggan',
        created_at: now,
      });

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'payment',
        entity_id: paymentId,
        action: 'collect_debt',
        old_data: null,
        new_data: {
          customer_id: parsed.customer_id,
          amount: parsed.amount,
          allocations: parsed.allocations,
        },
        created_at: now,
      });

      await db.idempotency_records.put({
        idempotency_key: idempotencyKey,
        operation_type: 'collect_debt_payment',
        result_id: paymentId,
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: idempotencyKey,
        operation_type: 'collect_debt_payment',
        entity_type: 'payment',
        entity_id: paymentId,
        payload: {
          payment_id: paymentId,
          customer_id: parsed.customer_id,
          wallet_id: parsed.wallet_id,
          payment_method: parsed.payment_method,
          payment_date: parsed.payment_date,
          amount: parsed.amount,
          notes: parsed.notes ?? '',
          allocations: parsed.allocations,
        },
        status: 'pending',
        retry_count: 0,
        last_error: null,
        created_at: now,
        updated_at: now,
      });
    },
  );

  await syncEngine.notifyListeners();
  void syncEngine.requestBackgroundSync();
  void syncEngine.flushQueue();
  return payment;
}

export async function updateReceivableDetails(
  ownerId: string,
  receivableId: string,
  updates: { due_date?: string | null; reminder_enabled?: boolean; notes?: string },
): Promise<Receivable> {
  const existing = await db.receivables.get(receivableId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Data piutang tidak ditemukan.');
  }

  const nextDue = updates.due_date !== undefined ? updates.due_date : existing.due_date;
  const nextStatus =
    existing.status === 'void'
      ? 'void'
      : computeReceivableStatus(existing.outstanding_amount, existing.paid_amount, nextDue, toWibDateKey());

  const updated: Receivable = {
    ...existing,
    due_date: nextDue,
    reminder_enabled:
      existing.outstanding_amount === 0
        ? false
        : updates.reminder_enabled !== undefined
          ? updates.reminder_enabled
          : existing.reminder_enabled,
    status: nextStatus,
    notes: updates.notes !== undefined ? updates.notes : existing.notes,
    updated_at: new Date().toISOString(),
  };

  await db.receivables.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'update_receivable',
    entityType: 'receivable',
    entityId: updated.id,
    payload: {
      due_date: updated.due_date,
      reminder_enabled: updated.reminder_enabled,
      status: updated.status,
      notes: updated.notes,
      updated_at: updated.updated_at,
    },
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}
