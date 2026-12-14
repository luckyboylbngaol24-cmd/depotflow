import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllDepotTables, db } from '../data/dexieDb';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { getActiveSession, hasOwnerAccount, logoutOwner } from '../services/authService';
import { createCustomer } from '../services/customerService';
import { recordExpense, voidExpense } from '../services/expenseService';
import { buildBackupJsonPayload, restoreFullBackupJson } from '../services/exportService';
import { adjustInventory } from '../services/inventoryService';
import { allocateAmountFIFO, collectDebtPayment } from '../services/receivableService';
import { generateFullReport } from '../services/reportService';
import { createSale, editSale, voidSale } from '../services/salesService';
import { runInitialSetup } from '../services/setupService';
import { recordCashReconciliation, verifyWalletLedgerIntegrity } from '../services/walletService';

async function bootstrap() {
  await clearAllDepotTables();
  const sess = await runInitialSetup({
    email: 'owner@depotflow.id',
    password: 'Password123!',
    businessName: 'Depot Integritas',
    ownerName: 'Owner',
    phone: '0811111111',
    address: 'Jl. Uji No. 2',
    defaultPrice: 5000,
    initialCash: 100_000,
    initialBank: 0,
    initialEwallet: 0,
    initialFilled: 50,
    initialEmpty: 10,
  });
  const wallets = await db.wallets.where('owner_id').equals(sess.ownerId).toArray();
  const product = (await db.products.where('owner_id').equals(sess.ownerId).first())!;
  return {
    ownerId: sess.ownerId,
    cashWallet: wallets.find((w) => w.type === 'cash')!,
    bankWallet: wallets.find((w) => w.type === 'bank')!,
    product,
  };
}

describe('DepotFlow — Data Integrity, Reversals & Validation Guards', () => {
  beforeEach(async () => {
    await clearAllDepotTables();
  });

  it('Void sale reverses wallet balance, voids receivable, restores inventory & keeps audit log', async () => {
    const { ownerId, cashWallet, product } = await bootstrap();
    const cust = await createCustomer(ownerId, { name: 'Pelanggan Void', phone: '08129999888' });
    const today = toWibDateKey();

    const { sale, receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 30_000,
      wallet_id: cashWallet.id,
      due_date: today,
      deduct_filled_stock: true,
      empty_returned_count: 10,
    });

    await voidSale(ownerId, sale.id, 'Salah input pesanan pelanggan');

    const voidedSale = (await db.sales.get(sale.id))!;
    const voidedRec = (await db.receivables.get(receivable!.id))!;
    const cashAfter = (await db.wallets.get(cashWallet.id))!;
    const filledAfter = (await db.inventory.filter((i) => i.item_type === 'filled_gallon').first())!;
    const emptyAfter = (await db.inventory.filter((i) => i.item_type === 'empty_gallon').first())!;
    const report = await generateFullReport(ownerId, today, today);

    expect(voidedSale.status).toBe('void');
    expect(voidedSale.void_reason).toBe('Salah input pesanan pelanggan');
    expect(voidedRec.status).toBe('void');
    expect(voidedRec.outstanding_amount).toBe(0);
    expect(cashAfter.current_balance).toBe(100_000);
    expect(filledAfter.current_quantity).toBe(50);
    expect(emptyAfter.current_quantity).toBe(10);
    expect(report.summary.omzet).toBe(0);

    const ledgerCheck = await verifyWalletLedgerIntegrity(cashWallet.id);
    expect(ledgerCheck.matches).toBe(true);
  });

  it('Edit sale adjusts receivable and inventory delta accurately & rejects reducing total below paid amount', async () => {
    const { ownerId, cashWallet, product } = await bootstrap();
    const cust = await createCustomer(ownerId, { name: 'Pak Anton' });
    const today = toWibDateKey();

    const { sale, receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 30_000,
      wallet_id: cashWallet.id,
      due_date: today,
      deduct_filled_stock: true,
    });

    // Reject reducing total below already paid Rp30,000
    await expect(
      editSale(ownerId, sale.id, {
        customer_id: cust.id,
        transaction_date: wibDateInputToIso(today, '10:00'),
        items: [{ product_id: product.id, product_name: product.name, quantity: 4, unit_price: 5000 }],
        discount: 0,
        due_date: today,
        notes: 'Coba kecilkan',
      }),
    ).rejects.toThrow();

    // Increase from 10 to 15 gallons -> total Rp75,000, outstanding Rp45,000, filled stock 50 - 15 = 35
    await editSale(ownerId, sale.id, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 15, unit_price: 5000 }],
      discount: 0,
      due_date: today,
      notes: 'Tambah 5 galon',
    });

    const updatedRec = (await db.receivables.get(receivable!.id))!;
    const filledAfter = (await db.inventory.filter((i) => i.item_type === 'filled_gallon').first())!;
    expect(updatedRec.total_amount).toBe(75_000);
    expect(updatedRec.outstanding_amount).toBe(45_000);
    expect(filledAfter.current_quantity).toBe(35);
  });

  it('Multi-invoice debt collection allocates FIFO across multiple invoices & rejects overpayment', async () => {
    const { ownerId, bankWallet, product } = await bootstrap();
    const cust = await createCustomer(ownerId, { name: 'Depot Mitra' });
    const today = toWibDateKey();

    const s1 = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '08:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'credit',
      paid_amount: 0,
      wallet_id: null,
      due_date: '2026-12-10',
    });

    const s2 = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'credit',
      paid_amount: 0,
      wallet_id: null,
      due_date: '2026-12-15',
    });

    // Reject overpayment above Rp100,000 total
    await expect(
      collectDebtPayment(ownerId, {
        customer_id: cust.id,
        wallet_id: bankWallet.id,
        payment_method: 'bank_transfer',
        payment_date: wibDateInputToIso(today, '11:00'),
        amount: 60_000,
        allocations: [{ receivable_id: s1.receivable!.id, amount: 60_000 }],
      }),
    ).rejects.toThrow();

    // Pay Rp70,000 FIFO -> settles s1 (50,000) completely and s2 (20,000) partially
    const allocs = allocateAmountFIFO([s1.receivable!, s2.receivable!], 70_000);
    await collectDebtPayment(ownerId, {
      customer_id: cust.id,
      wallet_id: bankWallet.id,
      payment_method: 'bank_transfer',
      payment_date: wibDateInputToIso(today, '12:00'),
      amount: 70_000,
      allocations: allocs,
    });

    const r1 = (await db.receivables.get(s1.receivable!.id))!;
    const r2 = (await db.receivables.get(s2.receivable!.id))!;
    expect(r1.status).toBe('paid');
    expect(r1.outstanding_amount).toBe(0);
    expect(r2.status).toBe('partially_paid');
    expect(r2.outstanding_amount).toBe(30_000);
  });

  it('Enforces validation guards (anonymous credit, negative stock, cash reconciliation adjustment)', async () => {
    const { ownerId, cashWallet, product } = await bootstrap();
    const today = toWibDateKey();

    // Anonymous walk-in credit must fail
    await expect(
      createSale(ownerId, {
        customer_id: null,
        transaction_date: wibDateInputToIso(today, '10:00'),
        items: [{ product_id: product.id, product_name: product.name, quantity: 2, unit_price: 5000 }],
        discount: 0,
        payment_method: 'credit',
        paid_amount: 0,
        wallet_id: null,
        due_date: today,
      }),
    ).rejects.toThrow();

    // Negative stock adjustment must fail
    const filledInv = (await db.inventory.filter((i) => i.item_type === 'filled_gallon').first())!;
    await expect(
      adjustInventory(ownerId, {
        inventory_id: filledInv.id,
        movement_type: 'loss',
        quantity: 999,
        notes: 'Uji stok negatif',
      }),
    ).rejects.toThrow();

    // Cash reconciliation with adjustment preserves ledger consistency
    const rec = await recordCashReconciliation(ownerId, {
      wallet_id: cashWallet.id,
      actual_balance: 95_000,
      notes: 'Uang kembalian kurang Rp5.000',
      checked_at: wibDateInputToIso(today, '20:00'),
      apply_adjustment: true,
    });
    expect(rec.difference).toBe(-5_000);
    const updatedCash = (await db.wallets.get(cashWallet.id))!;
    expect(updatedCash.current_balance).toBe(95_000);
    const check = await verifyWalletLedgerIntegrity(cashWallet.id);
    expect(check.matches).toBe(true);
  });

  it('Refill-on-demand default (no stock) allows sales/edits cleanly & expense void restores wallet ledger', async () => {
    await clearAllDepotTables();
    const sess = await runInitialSetup({
      email: 'owner@depotflow.id',
      password: 'Password123!',
      businessName: 'Depot Isi Ulang Jaya',
      ownerName: 'Pak Andi',
      phone: '0812345678',
      address: 'Jl. Tirta No. 9',
      defaultPrice: 5000,
      initialCash: 500_000,
      initialBank: 0,
      initialEwallet: 0,
      initialFilled: 0,
      initialEmpty: 0,
    });

    const settings = (await db.app_settings.where('owner_id').equals(sess.ownerId).first())!;
    expect(settings.auto_deduct_filled).toBe(false);
    expect(settings.auto_add_empty_on_return).toBe(false);

    const wallets = await db.wallets.where('owner_id').equals(sess.ownerId).toArray();
    const cashWallet = wallets.find((w) => w.type === 'cash')!;
    const product = (await db.products.where('owner_id').equals(sess.ownerId).first())!;
    const categories = await db.expense_categories.where('owner_id').equals(sess.ownerId).toArray();

    expect(categories.some((c) => c.name === 'Maintenance Filter')).toBe(true);
    const galonBaruCat = categories.find((c) => c.name === 'Pembelian Galon Baru');
    expect(galonBaruCat).toBeDefined();

    const cust = await createCustomer(sess.ownerId, { name: 'Warung Segar' });
    const today = toWibDateKey();

    // Create refill-on-demand sale without stock tracking
    const { sale } = await createSale(sess.ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 50_000,
      wallet_id: cashWallet.id,
      due_date: null,
    });

    // Editing quantity upwards must succeed cleanly without hitting stock guard
    await editSale(sess.ownerId, sale.id, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:30'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 15, unit_price: 5000 }],
      discount: 0,
      due_date: today,
      notes: 'Pelanggan tambah 5 galon saat diisi',
    });

    const filledAfter = (await db.inventory.filter((i) => i.item_type === 'filled_gallon').first())!;
    expect(filledAfter.current_quantity).toBe(0);

    // Record expense "Pembelian Galon Baru" Rp150,000 from cash wallet
    const exp = await recordExpense(sess.ownerId, {
      category_id: galonBaruCat!.id,
      wallet_id: cashWallet.id,
      amount: 150_000,
      expense_date: wibDateInputToIso(today, '11:00'),
      description: 'Beli 3 galon baru cadangan',
    });

    expect((await db.wallets.get(cashWallet.id))!.current_balance).toBe(400_000);
    const reportBeforeVoid = await generateFullReport(sess.ownerId, today, today);
    expect(reportBeforeVoid.summary.pengeluaranOperasional).toBe(150_000);

    // Void expense restores wallet balance and zeros out operational expense
    await voidExpense(sess.ownerId, exp.id, 'Batal beli galon baru');
    expect((await db.wallets.get(cashWallet.id))!.current_balance).toBe(550_000);

    const reportAfterVoid = await generateFullReport(sess.ownerId, today, today);
    expect(reportAfterVoid.summary.pengeluaranOperasional).toBe(0);
    expect((await verifyWalletLedgerIntegrity(cashWallet.id)).matches).toBe(true);
  });

  it('Passwordless local setup enables anti-wipe guard, resumes session when localStorage is cleared, and respects manual lock', async () => {
    const hadLocalStorage = 'localStorage' in globalThis;
    const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear() {
        store.clear();
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null;
      },
      removeItem(key: string) {
        store.delete(key);
      },
      setItem(key: string, value: string) {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });

    try {
      await clearAllDepotTables();
      const sess = await runInitialSetup({
        businessName: 'Depot Lokal',
        ownerName: 'Pak Budi',
        phone: '',
        address: '',
        defaultPrice: 5000,
        initialCash: 50_000,
        initialBank: 0,
        initialEwallet: 0,
        enableLock: false,
      });

      expect(sess.lockEnabled).toBe(false);

      await expect(
        runInitialSetup({
          businessName: 'Depot Timpa',
          ownerName: 'Lain',
          phone: '',
          address: '',
          defaultPrice: 5000,
          initialCash: 0,
          initialBank: 0,
          initialEwallet: 0,
          enableLock: false,
        }),
      ).rejects.toThrow('Data depot lokal sudah tersimpan');

      memoryStorage.clear();

      const resumed = await getActiveSession();
      expect(resumed?.ownerId).toBe(sess.ownerId);
      expect(resumed?.lockEnabled).toBe(false);

      await logoutOwner();
      expect(await getActiveSession()).toBeNull();
    } finally {
      if (hadLocalStorage && prevDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
      } else {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    }
  });

  it('Backup & Restore remaps owner_id cleanly across different installations while preserving ledger integrity', async () => {
    const ownerA = await bootstrap();
    const today = toWibDateKey();
    const cust = await createCustomer(ownerA.ownerId, { name: 'Pelanggan Backup', phone: '0812111222' });
    const categoriesA = await db.expense_categories.where('owner_id').equals(ownerA.ownerId).toArray();
    const bensinCat = categoriesA.find((c) => c.name === 'Bensin') ?? categoriesA[0];

    await createSale(ownerA.ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: ownerA.product.id, product_name: ownerA.product.name, quantity: 6, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 30_000,
      wallet_id: ownerA.cashWallet.id,
      due_date: null,
    });

    await createSale(ownerA.ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: ownerA.product.id, product_name: ownerA.product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 20_000,
      wallet_id: ownerA.cashWallet.id,
      due_date: today,
    });

    await recordExpense(ownerA.ownerId, {
      category_id: bensinCat.id,
      wallet_id: ownerA.cashWallet.id,
      amount: 15_000,
      expense_date: wibDateInputToIso(today, '12:00'),
      description: 'Bensin pengantaran',
    });

    const { json } = await buildBackupJsonPayload(ownerA.ownerId);

    // Bootstrap fresh device with a different ownerId
    const ownerB = await bootstrap();
    expect(ownerB.ownerId).not.toBe(ownerA.ownerId);

    const restoredSess = await restoreFullBackupJson(json, {
      ownerId: ownerB.ownerId,
      email: 'b@depot.id',
      mode: 'local',
    });

    expect(restoredSess.ownerId).toBe(ownerB.ownerId);

    const salesB = await db.sales.where('owner_id').equals(ownerB.ownerId).toArray();
    const customersB = await db.customers.where('owner_id').equals(ownerB.ownerId).toArray();
    const receivablesB = await db.receivables.where('owner_id').equals(ownerB.ownerId).toArray();
    const expensesB = await db.expenses.where('owner_id').equals(ownerB.ownerId).toArray();
    const walletsB = await db.wallets.where('owner_id').equals(ownerB.ownerId).toArray();

    expect(salesB).toHaveLength(2);
    expect(customersB).toHaveLength(1);
    expect(customersB[0].name).toBe('Pelanggan Backup');
    expect(receivablesB).toHaveLength(1);
    expect(receivablesB[0].outstanding_amount).toBe(30_000);
    expect(expensesB).toHaveLength(1);
    expect(walletsB).toHaveLength(3);

    const cashWalletB = walletsB.find((w) => w.type === 'cash')!;
    expect(cashWalletB.current_balance).toBe(100_000 + 30_000 + 20_000 - 15_000);
    expect((await verifyWalletLedgerIntegrity(cashWalletB.id)).matches).toBe(true);
  });

  it('Backup Restore works onto a completely empty device before any setup', async () => {
    const ownerA = await bootstrap();
    const today = toWibDateKey();
    const cust = await createCustomer(ownerA.ownerId, { name: 'Pelanggan Kosong' });
    await createSale(ownerA.ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '08:00'),
      items: [{ product_id: ownerA.product.id, product_name: ownerA.product.name, quantity: 4, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 20_000,
      wallet_id: ownerA.cashWallet.id,
      due_date: null,
    });
    const { json } = await buildBackupJsonPayload(ownerA.ownerId);

    const hadLocalStorage = 'localStorage' in globalThis;
    const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear() {
        store.clear();
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null;
      },
      removeItem(key: string) {
        store.delete(key);
      },
      setItem(key: string, value: string) {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });

    try {
      await clearAllDepotTables();
      memoryStorage.clear();

      const restoredSess = await restoreFullBackupJson(json, null);
      expect(await hasOwnerAccount()).toBe(true);

      const active = await getActiveSession();
      expect(active?.ownerId).toBe(restoredSess.ownerId);

      const sales = await db.sales.where('owner_id').equals(restoredSess.ownerId).toArray();
      const customers = await db.customers.where('owner_id').equals(restoredSess.ownerId).toArray();
      const wallets = await db.wallets.where('owner_id').equals(restoredSess.ownerId).toArray();
      expect(sales).toHaveLength(1);
      expect(customers).toHaveLength(1);
      expect(wallets).toHaveLength(3);
    } finally {
      if (hadLocalStorage && prevDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
      } else {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    }
  });
});
