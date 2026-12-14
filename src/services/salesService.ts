import { db } from '../data/dexieDb';
import { calculateSaleTotals } from '../domain/finance';
import { computeReceivableStatus } from '../domain/reminders';
import type {
  Payment,
  PaymentAllocation,
  Receivable,
  Sale,
  SaleItem,
  SettlementMethod,
  SyncQueueItem,
} from '../domain/types';
import { createSaleSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toWibDateKey } from '../lib/date';
import { generateInvoiceNumber, toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export interface CreateSaleInput {
  customer_id: string | null;
  transaction_date: string;
  items: Array<{
    product_id: string | null;
    product_name: string;
    quantity: number;
    unit_price: number;
  }>;
  discount: number;
  payment_method: 'cash' | 'bank_transfer' | 'qris' | 'credit' | 'partial';
  paid_amount: number;
  wallet_id: string | null;
  due_date: string | null;
  reminder_enabled?: boolean;
  notes?: string;
  deduct_filled_stock?: boolean;
  empty_returned_count?: number;
  allow_negative_stock?: boolean;
  idempotency_key?: string;
}

export async function createSale(
  ownerId: string,
  rawInput: CreateSaleInput,
): Promise<{ sale: Sale; receivable: Receivable | null }> {
  const parsed = createSaleSchema.parse(rawInput);
  const idempotencyKey = rawInput.idempotency_key ?? generateUUID();

  // Check local idempotency to prevent duplicates
  const existingIdem = await db.idempotency_records.get(idempotencyKey);
  if (existingIdem) {
    const existingSale = await db.sales.get(existingIdem.result_id);
    const existingRec = existingSale
      ? (await db.receivables.where('sale_id').equals(existingSale.id).first()) ?? null
      : null;
    if (existingSale) {
      return { sale: existingSale, receivable: existingRec };
    }
  }

  const { subtotal, discount, totalAmount, totalGallons } = calculateSaleTotals(
    parsed.items,
    parsed.discount,
  );
  const paidAmount = toRupiahInt(parsed.paid_amount);
  const outstandingAmount = totalAmount - paidAmount;
  const now = new Date().toISOString();
  const saleId = generateUUID();
  const invoiceNumber = generateInvoiceNumber(parsed.transaction_date);

  const sale: Sale = {
    id: saleId,
    owner_id: ownerId,
    invoice_number: invoiceNumber,
    customer_id: parsed.customer_id,
    transaction_date: parsed.transaction_date,
    subtotal,
    discount,
    total_amount: totalAmount,
    paid_amount: paidAmount,
    payment_method: parsed.payment_method,
    status: 'completed',
    void_reason: null,
    voided_at: null,
    notes: parsed.notes ?? '',
    created_at: now,
    updated_at: now,
  };

  const saleItems: SaleItem[] = parsed.items.map((it) => ({
    id: generateUUID(),
    owner_id: ownerId,
    sale_id: saleId,
    product_id: it.product_id,
    product_name: it.product_name,
    quantity: it.quantity,
    unit_price: toRupiahInt(it.unit_price),
    subtotal: it.quantity * toRupiahInt(it.unit_price),
  }));

  let createdReceivable: Receivable | null = null;

  await db.transaction(
    'rw',
    [
      db.sales,
      db.sale_items,
      db.payments,
      db.payment_allocations,
      db.receivables,
      db.wallets,
      db.wallet_transactions,
      db.inventory,
      db.inventory_movements,
      db.audit_logs,
      db.sync_queue,
      db.idempotency_records,
    ],
    async () => {
      // Check stock availability first
      const filledInv = await db.inventory
        .where('owner_id')
        .equals(ownerId)
        .filter((i) => i.item_type === 'filled_gallon')
        .first();

      if (parsed.deduct_filled_stock && filledInv) {
        if (!parsed.allow_negative_stock && filledInv.current_quantity < totalGallons) {
          throw new Error(
            `Stok galon isi tidak mencukupi (tersedia ${filledInv.current_quantity}, butuh ${totalGallons}).`,
          );
        }
      }

      if (paidAmount > 0 && parsed.wallet_id) {
        const wallet = await db.wallets.get(parsed.wallet_id);
        if (!wallet || wallet.owner_id !== ownerId || !wallet.is_active) {
          throw new Error('Wallet penerima tidak ditemukan atau nonaktif.');
        }

        const settlementMethod: SettlementMethod =
          parsed.payment_method === 'bank_transfer' || parsed.payment_method === 'qris'
            ? parsed.payment_method
            : 'cash';

        const paymentId = generateUUID();
        const payment: Payment = {
          id: paymentId,
          owner_id: ownerId,
          customer_id: parsed.customer_id,
          sale_id: saleId,
          wallet_id: wallet.id,
          payment_date: parsed.transaction_date,
          amount: paidAmount,
          payment_method: settlementMethod,
          status: 'valid',
          notes: `Pembayaran penjualan ${invoiceNumber}`,
          created_at: now,
        };

        await db.payments.put(payment);
        await db.wallets.update(wallet.id, {
          current_balance: toRupiahInt(wallet.current_balance) + paidAmount,
          updated_at: now,
        });
        await db.wallet_transactions.put({
          id: generateUUID(),
          owner_id: ownerId,
          wallet_id: wallet.id,
          transaction_type: 'sale_payment',
          direction: 'in',
          reference_type: 'sale',
          reference_id: saleId,
          amount: paidAmount,
          transaction_date: parsed.transaction_date,
          description: `Penjualan ${invoiceNumber}`,
          created_at: now,
        });

        let receivableId: string | null = null;
        if (outstandingAmount > 0 && parsed.customer_id) {
          receivableId = generateUUID();
          createdReceivable = {
            id: receivableId,
            owner_id: ownerId,
            sale_id: saleId,
            customer_id: parsed.customer_id,
            total_amount: totalAmount,
            paid_amount: paidAmount,
            outstanding_amount: outstandingAmount,
            due_date: parsed.due_date,
            reminder_enabled: parsed.reminder_enabled,
            status: computeReceivableStatus(outstandingAmount, paidAmount, parsed.due_date, toWibDateKey()),
            notes: parsed.notes ?? '',
            created_at: now,
            updated_at: now,
          };
          await db.receivables.put(createdReceivable);
        }

        const alloc: PaymentAllocation = {
          id: generateUUID(),
          owner_id: ownerId,
          payment_id: paymentId,
          sale_id: saleId,
          receivable_id: receivableId,
          allocated_amount: paidAmount,
          created_at: now,
        };
        await db.payment_allocations.put(alloc);
      } else if (outstandingAmount > 0 && parsed.customer_id) {
        createdReceivable = {
          id: generateUUID(),
          owner_id: ownerId,
          sale_id: saleId,
          customer_id: parsed.customer_id,
          total_amount: totalAmount,
          paid_amount: 0,
          outstanding_amount: outstandingAmount,
          due_date: parsed.due_date,
          reminder_enabled: parsed.reminder_enabled,
          status: computeReceivableStatus(outstandingAmount, 0, parsed.due_date, toWibDateKey()),
          notes: parsed.notes ?? '',
          created_at: now,
          updated_at: now,
        };
        await db.receivables.put(createdReceivable);
      }

      await db.sales.put(sale);
      await db.sale_items.bulkPut(saleItems);

      if (parsed.deduct_filled_stock && filledInv) {
        const nextQty = filledInv.current_quantity - totalGallons;
        await db.inventory.update(filledInv.id, {
          current_quantity: Math.max(0, nextQty),
          updated_at: now,
        });
        await db.inventory_movements.put({
          id: generateUUID(),
          owner_id: ownerId,
          inventory_id: filledInv.id,
          movement_type: 'sale',
          quantity: -totalGallons,
          reference_type: 'sale',
          reference_id: saleId,
          notes: `Penjualan ${invoiceNumber}`,
          created_at: now,
        });
      }

      if (parsed.empty_returned_count > 0) {
        const emptyInv = await db.inventory
          .where('owner_id')
          .equals(ownerId)
          .filter((i) => i.item_type === 'empty_gallon')
          .first();
        if (emptyInv) {
          await db.inventory.update(emptyInv.id, {
            current_quantity: emptyInv.current_quantity + parsed.empty_returned_count,
            updated_at: now,
          });
          await db.inventory_movements.put({
            id: generateUUID(),
            owner_id: ownerId,
            inventory_id: emptyInv.id,
            movement_type: 'return_empty',
            quantity: parsed.empty_returned_count,
            reference_type: 'sale',
            reference_id: saleId,
            notes: `Galon kosong kembali (${invoiceNumber})`,
            created_at: now,
          });
        }
      }

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'sale',
        entity_id: saleId,
        action: 'create',
        old_data: null,
        new_data: {
          invoice_number: invoiceNumber,
          total_amount: totalAmount,
          paid_amount: paidAmount,
          outstanding: outstandingAmount,
        },
        created_at: now,
      });

      await db.idempotency_records.put({
        idempotency_key: idempotencyKey,
        operation_type: 'create_sale',
        result_id: saleId,
        created_at: now,
      });

      const queueItem: SyncQueueItem = {
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: idempotencyKey,
        operation_type: 'create_sale',
        entity_type: 'sale',
        entity_id: saleId,
        payload: {
          sale_id: saleId,
          invoice_number: invoiceNumber,
          customer_id: parsed.customer_id,
          transaction_date: parsed.transaction_date,
          discount,
          payment_method: parsed.payment_method,
          paid_amount: paidAmount,
          wallet_id: parsed.wallet_id,
          due_date: parsed.due_date,
          reminder_enabled: parsed.reminder_enabled,
          notes: parsed.notes ?? '',
          items: saleItems.map((si) => ({
            id: si.id,
            product_id: si.product_id,
            product_name: si.product_name,
            quantity: si.quantity,
            unit_price: si.unit_price,
          })),
          deduct_filled_stock: parsed.deduct_filled_stock,
          empty_returned_count: parsed.empty_returned_count,
        },
        status: 'pending',
        retry_count: 0,
        last_error: null,
        created_at: now,
        updated_at: now,
      };
      await db.sync_queue.put(queueItem);
    },
  );

  await syncEngine.notifyListeners();
  void syncEngine.requestBackgroundSync();
  void syncEngine.flushQueue();
  return { sale, receivable: createdReceivable };
}

export async function editSale(
  ownerId: string,
  saleId: string,
  input: {
    customer_id: string | null;
    transaction_date: string;
    items: Array<{
      product_id: string | null;
      product_name: string;
      quantity: number;
      unit_price: number;
    }>;
    discount: number;
    due_date: string | null;
    notes: string;
    deduct_filled_stock?: boolean;
  },
): Promise<Sale> {
  const existing = await db.sales.get(saleId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Transaksi tidak ditemukan.');
  }
  if (existing.status === 'void') {
    throw new Error('Transaksi yang sudah dibatalkan tidak dapat diubah.');
  }

  const { subtotal, discount, totalAmount, totalGallons } = calculateSaleTotals(input.items, input.discount);
  if (totalGallons <= 0) {
    throw new Error('Jumlah galon minimal 1.');
  }
  if (totalAmount < existing.paid_amount) {
    throw new Error(
      `Total tagihan baru (${totalAmount}) tidak boleh lebih kecil dari nominal yang sudah dibayar (${existing.paid_amount}). Batalkan transaksi jika ingin mengembalikan pembayaran.`,
    );
  }

  const newOutstanding = totalAmount - existing.paid_amount;
  if (newOutstanding > 0 && !input.customer_id) {
    throw new Error('Transaksi dengan sisa piutang wajib memilih pelanggan.');
  }

  const now = new Date().toISOString();
  let updatedSale!: Sale;

  await db.transaction(
    'rw',
    [
      db.sales,
      db.sale_items,
      db.receivables,
      db.inventory,
      db.inventory_movements,
      db.audit_logs,
      db.sync_queue,
    ],
    async () => {
      const oldItems = await db.sale_items.where('sale_id').equals(saleId).toArray();
      const oldQty = oldItems.reduce((s, it) => s + it.quantity, 0);
      const qtyDelta = totalGallons - oldQty;

      updatedSale = {
        ...existing,
        customer_id: input.customer_id,
        transaction_date: input.transaction_date,
        subtotal,
        discount,
        total_amount: totalAmount,
        notes: input.notes,
        updated_at: now,
      };
      await db.sales.put(updatedSale);

      await db.sale_items.where('sale_id').equals(saleId).delete();
      const newSaleItems: SaleItem[] = input.items.map((it) => ({
        id: generateUUID(),
        owner_id: ownerId,
        sale_id: saleId,
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: it.quantity,
        unit_price: toRupiahInt(it.unit_price),
        subtotal: it.quantity * toRupiahInt(it.unit_price),
      }));
      await db.sale_items.bulkPut(newSaleItems);

      const rec = await db.receivables.where('sale_id').equals(saleId).first();
      if (rec) {
        const nextStatus = computeReceivableStatus(newOutstanding, existing.paid_amount, input.due_date, toWibDateKey());
        await db.receivables.update(rec.id, {
          customer_id: input.customer_id ?? rec.customer_id,
          total_amount: totalAmount,
          outstanding_amount: newOutstanding,
          due_date: input.due_date,
          status: nextStatus,
          reminder_enabled: newOutstanding === 0 ? false : rec.reminder_enabled,
          updated_at: now,
        });
      } else if (newOutstanding > 0 && input.customer_id) {
        await db.receivables.put({
          id: generateUUID(),
          owner_id: ownerId,
          sale_id: saleId,
          customer_id: input.customer_id,
          total_amount: totalAmount,
          paid_amount: existing.paid_amount,
          outstanding_amount: newOutstanding,
          due_date: input.due_date,
          reminder_enabled: true,
          status: computeReceivableStatus(newOutstanding, existing.paid_amount, input.due_date, toWibDateKey()),
          notes: input.notes,
          created_at: now,
          updated_at: now,
        });
      }

      const hadInitialStockDeduction =
        (await db.inventory_movements
          .where('reference_id')
          .equals(saleId)
          .filter((m) => m.movement_type === 'sale')
          .count()) > 0;
      const deductFilled = input.deduct_filled_stock ?? hadInitialStockDeduction;

      if (deductFilled && qtyDelta !== 0) {
        const filledInv = await db.inventory
          .where('owner_id')
          .equals(ownerId)
          .filter((i) => i.item_type === 'filled_gallon')
          .first();
        if (filledInv) {
          if (filledInv.current_quantity - qtyDelta < 0) {
            throw new Error('Stok galon isi tidak mencukupi untuk penambahan jumlah transaksi.');
          }
          await db.inventory.update(filledInv.id, {
            current_quantity: filledInv.current_quantity - qtyDelta,
            updated_at: now,
          });
          await db.inventory_movements.put({
            id: generateUUID(),
            owner_id: ownerId,
            inventory_id: filledInv.id,
            movement_type: 'correction',
            quantity: -qtyDelta,
            reference_type: 'sale_edit',
            reference_id: saleId,
            notes: `Koreksi edit ${existing.invoice_number}`,
            created_at: now,
          });
        }
      }

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'sale',
        entity_id: saleId,
        action: 'edit',
        old_data: { total_amount: existing.total_amount, quantity: oldQty },
        new_data: { total_amount: totalAmount, quantity: totalGallons },
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: generateUUID(),
        operation_type: 'edit_sale',
        entity_type: 'sale',
        entity_id: saleId,
        payload: {
          sale_id: saleId,
          customer_id: input.customer_id,
          transaction_date: input.transaction_date,
          discount,
          due_date: input.due_date,
          notes: input.notes,
          items: newSaleItems.map((si) => ({
            product_id: si.product_id,
            product_name: si.product_name,
            quantity: si.quantity,
            unit_price: si.unit_price,
          })),
          deduct_filled_stock: deductFilled,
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
  void syncEngine.flushQueue();
  return updatedSale;
}

export async function voidSale(ownerId: string, saleId: string, reason: string): Promise<void> {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Alasan pembatalan wajib diisi (minimal 3 karakter).');
  }

  const sale = await db.sales.get(saleId);
  if (!sale || sale.owner_id !== ownerId) {
    throw new Error('Transaksi tidak ditemukan.');
  }
  if (sale.status === 'void') {
    throw new Error('Transaksi sudah dibatalkan sebelumnya.');
  }

  const now = new Date().toISOString();

  await db.transaction(
    'rw',
    [
      db.sales,
      db.payments,
      db.payment_allocations,
      db.receivables,
      db.wallets,
      db.wallet_transactions,
      db.inventory,
      db.inventory_movements,
      db.audit_logs,
      db.sync_queue,
    ],
    async () => {
      await db.sales.update(saleId, {
        status: 'void',
        void_reason: cleanReason,
        voided_at: now,
        updated_at: now,
      });

      // Reverse allocations & wallet balances accurately
      const allocations = await db.payment_allocations.where('sale_id').equals(saleId).toArray();
      const processedPaymentIds = new Set<string>();

      for (const alloc of allocations) {
        const pay = await db.payments.get(alloc.payment_id);
        if (!pay || pay.status === 'void') continue;

        const allAllocsForPayment = await db.payment_allocations.where('payment_id').equals(pay.id).toArray();
        const isSingleSalePayment = allAllocsForPayment.every((a) => a.sale_id === saleId);

        const reversalAmount = isSingleSalePayment
          ? toRupiahInt(pay.amount)
          : toRupiahInt(alloc.allocated_amount);

        if (isSingleSalePayment && processedPaymentIds.has(pay.id)) continue;
        processedPaymentIds.add(pay.id);

        if (isSingleSalePayment) {
          await db.payments.update(pay.id, { status: 'void' });
        } else {
          // Multi-invoice payment: kurangi alokasi yang dibatalkan dari total payment valid
          const nextAmount = toRupiahInt(pay.amount) - reversalAmount;
          await db.payments.update(pay.id, {
            amount: Math.max(0, nextAmount),
            status: nextAmount <= 0 ? 'void' : 'valid',
          });
        }

        const wallet = await db.wallets.get(pay.wallet_id);
        if (wallet) {
          await db.wallets.update(wallet.id, {
            current_balance: toRupiahInt(wallet.current_balance) - reversalAmount,
            updated_at: now,
          });
          await db.wallet_transactions.put({
            id: generateUUID(),
            owner_id: ownerId,
            wallet_id: wallet.id,
            transaction_type: 'sale_void_reversal',
            direction: 'out',
            reference_type: 'sale',
            reference_id: saleId,
            amount: reversalAmount,
            transaction_date: now,
            description: `Pembatalan ${sale.invoice_number}: ${cleanReason}`,
            created_at: now,
          });
        }
      }

      // Void associated receivable
      const rec = await db.receivables.where('sale_id').equals(saleId).first();
      if (rec) {
        await db.receivables.update(rec.id, {
          status: 'void',
          outstanding_amount: 0,
          reminder_enabled: false,
          updated_at: now,
        });
      }

      // Reverse inventory movements caused by this sale (both initial & edit corrections)
      const invMovs = await db.inventory_movements
        .where('reference_id')
        .equals(saleId)
        .filter((m) => m.reference_type === 'sale' || m.reference_type === 'sale_edit')
        .toArray();

      for (const mov of invMovs) {
        const inv = await db.inventory.get(mov.inventory_id);
        if (inv) {
          await db.inventory.update(inv.id, {
            current_quantity: Math.max(0, inv.current_quantity - mov.quantity),
            updated_at: now,
          });
          await db.inventory_movements.put({
            id: generateUUID(),
            owner_id: ownerId,
            inventory_id: inv.id,
            movement_type: 'void_reversal',
            quantity: -mov.quantity,
            reference_type: 'sale_void',
            reference_id: saleId,
            notes: `Pembalikan stok batal ${sale.invoice_number}`,
            created_at: now,
          });
        }
      }

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'sale',
        entity_id: saleId,
        action: 'void',
        old_data: { status: sale.status, total_amount: sale.total_amount },
        new_data: { status: 'void', reason: cleanReason },
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: generateUUID(),
        operation_type: 'void_sale',
        entity_type: 'sale',
        entity_id: saleId,
        payload: { sale_id: saleId, reason: cleanReason },
        status: 'pending',
        retry_count: 0,
        last_error: null,
        created_at: now,
        updated_at: now,
      });
    },
  );

  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
}
