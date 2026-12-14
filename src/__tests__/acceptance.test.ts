import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllDepotTables, db } from '../data/dexieDb';
import type { SyncTransport } from '../data/supabaseSyncAdapter';
import { calculateFinancialSummary, reconstructWalletBalance } from '../domain/finance';
import type { SyncQueueItem } from '../domain/types';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { createCustomer } from '../services/customerService';
import { recordExpense } from '../services/expenseService';
import { collectDebtPayment } from '../services/receivableService';
import { generateDailyReminders } from '../services/reminderService';
import { generateFullReport } from '../services/reportService';
import { createSale } from '../services/salesService';
import { runInitialSetup } from '../services/setupService';
import { recordWalletIncome, transferWallet, verifyWalletLedgerIntegrity } from '../services/walletService';
import { syncEngine } from '../sync/syncEngine';

async function setupFreshDepot(opts?: { cash?: number; bank?: number; filled?: number }) {
  await clearAllDepotTables();
  syncEngine.setTransport(null);
  syncEngine.setOnlineOverride(null);

  const sess = await runInitialSetup({
    email: 'owner@depotflow.id',
    password: 'Password123!',
    businessName: 'DepotFlow Test',
    ownerName: 'Pak Pemilik',
    phone: '08123456789',
    address: 'Jl. Air Bersih No. 1',
    defaultPrice: 5000,
    initialCash: opts?.cash ?? 1_000_000,
    initialBank: opts?.bank ?? 500_000,
    initialEwallet: 0,
    initialFilled: opts?.filled ?? 30,
    initialEmpty: 10,
  });

  const wallets = await db.wallets.where('owner_id').equals(sess.ownerId).toArray();
  const product = (await db.products.where('owner_id').equals(sess.ownerId).first())!;
  const categories = await db.expense_categories.where('owner_id').equals(sess.ownerId).toArray();
  return {
    ownerId: sess.ownerId,
    cashWallet: wallets.find((w) => w.type === 'cash')!,
    bankWallet: wallets.find((w) => w.type === 'bank')!,
    ewallet: wallets.find((w) => w.type === 'ewallet')!,
    product,
    categories,
  };
}

describe('DepotFlow — 10 Acceptance Tests (Section 21)', () => {
  beforeEach(async () => {
    await clearAllDepotTables();
    syncEngine.setTransport(null);
    syncEngine.setOnlineOverride(null);
  });

  it('TEST 1 — CASH SALE: Sell 10 gallons at Rp5,000', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ cash: 100_000 });
    const today = toWibDateKey();

    const { receivable } = await createSale(ownerId, {
      customer_id: null,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 50_000,
      wallet_id: cashWallet.id,
      due_date: null,
    });

    const report = await generateFullReport(ownerId, today, today);
    const updatedCash = (await db.wallets.get(cashWallet.id))!;

    expect(report.summary.omzet).toBe(50_000);
    expect(updatedCash.current_balance).toBe(150_000);
    expect(receivable).toBeNull();
    expect(report.summary.totalPiutangSaatIni).toBe(0);
  });

  it('TEST 2 — PARTIAL CREDIT SALE: Sell 10 gallons at Rp5,000, pay Rp30,000', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ cash: 0 });
    const cust = await createCustomer(ownerId, { name: 'Budi Santoso', phone: '08120000111' });
    const today = toWibDateKey();

    const { receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 30_000,
      wallet_id: cashWallet.id,
      due_date: today,
    });

    const report = await generateFullReport(ownerId, today, today);
    const updatedCash = (await db.wallets.get(cashWallet.id))!;

    expect(report.summary.omzet).toBe(50_000);
    expect(updatedCash.current_balance).toBe(30_000);
    expect(receivable?.outstanding_amount).toBe(20_000);
    expect(report.summary.totalPiutangSaatIni).toBe(20_000);
  });

  it('TEST 3 — DEBT PAYMENT: Customer pays remaining Rp20,000 via bank', async () => {
    const { ownerId, cashWallet, bankWallet, product } = await setupFreshDepot({ cash: 0, bank: 0 });
    const cust = await createCustomer(ownerId, { name: 'Budi Santoso', phone: '08120000111' });
    const today = toWibDateKey();

    const { receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 30_000,
      wallet_id: cashWallet.id,
      due_date: today,
    });

    await collectDebtPayment(ownerId, {
      customer_id: cust.id,
      wallet_id: bankWallet.id,
      payment_method: 'bank_transfer',
      payment_date: wibDateInputToIso(today, '12:00'),
      amount: 20_000,
      allocations: [{ receivable_id: receivable!.id, amount: 20_000 }],
    });

    const report = await generateFullReport(ownerId, today, today);
    const updatedBank = (await db.wallets.get(bankWallet.id))!;
    const updatedRec = (await db.receivables.get(receivable!.id))!;

    expect(report.summary.omzet).toBe(50_000); // Revenue did NOT increase
    expect(updatedBank.current_balance).toBe(20_000);
    expect(updatedRec.outstanding_amount).toBe(0);
    expect(updatedRec.status).toBe('paid');
    expect(updatedRec.reminder_enabled).toBe(false);
  });

  it('TEST 4 — PARTIAL DEBT PAYMENT: Outstanding Rp100,000, pays Rp30,000', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ cash: 0, filled: 50 });
    const cust = await createCustomer(ownerId, { name: 'Ibu Siti', phone: '08120000222' });
    const today = toWibDateKey();

    const { receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '08:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 20, unit_price: 5000 }],
      discount: 0,
      payment_method: 'credit',
      paid_amount: 0,
      wallet_id: null,
      due_date: today,
    });

    await collectDebtPayment(ownerId, {
      customer_id: cust.id,
      wallet_id: cashWallet.id,
      payment_method: 'cash',
      payment_date: wibDateInputToIso(today, '11:00'),
      amount: 30_000,
      allocations: [{ receivable_id: receivable!.id, amount: 30_000 }],
    });

    const updatedRec = (await db.receivables.get(receivable!.id))!;
    const updatedCash = (await db.wallets.get(cashWallet.id))!;

    expect(updatedRec.outstanding_amount).toBe(70_000);
    expect(updatedRec.status).toBe('partially_paid');
    expect(updatedRec.reminder_enabled).toBe(true);
    expect(updatedCash.current_balance).toBe(30_000);
  });

  it('TEST 5 — DAILY REMINDER: Generates daily at configured time, deduplicates same day, stops when paid', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ cash: 0 });
    const cust = await createCustomer(ownerId, { name: 'Budi Santoso', phone: '08123456789' });
    const today = toWibDateKey();

    const { receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '08:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 15, unit_price: 5000 }],
      discount: 0,
      payment_method: 'credit',
      paid_amount: 0,
      wallet_id: null,
      due_date: today,
      reminder_enabled: true,
    });

    // Before 09:00 -> should NOT generate automatically
    const earlyRun = await generateDailyReminders(ownerId, { dateKey: today, currentTimeWib: '08:30' });
    expect(earlyRun.length).toBe(0);

    // At 09:00 -> generates 1 reminder
    const firstRun = await generateDailyReminders(ownerId, { dateKey: today, currentTimeWib: '09:00' });
    expect(firstRun.length).toBe(1);
    expect(firstRun[0].message).toContain('Budi Santoso');
    expect(firstRun[0].message).toContain('Rp75.000');

    // Duplicate run on same day -> 0 duplicates
    const dupRun = await generateDailyReminders(ownerId, { dateKey: today, currentTimeWib: '10:00' });
    expect(dupRun.length).toBe(0);

    // Full settlement -> next day reminder stops
    await collectDebtPayment(ownerId, {
      customer_id: cust.id,
      wallet_id: cashWallet.id,
      payment_method: 'cash',
      payment_date: wibDateInputToIso(today, '13:00'),
      amount: 75_000,
      allocations: [{ receivable_id: receivable!.id, amount: 75_000 }],
    });

    const nextDay = '2026-12-20';
    const afterPaidRun = await generateDailyReminders(ownerId, { dateKey: nextDay, currentTimeWib: '09:00' });
    expect(afterPaidRun.length).toBe(0);
  });

  it('TEST 6 — WALLET TRANSFER: Transfer Rp500,000 from cash to bank', async () => {
    const { ownerId, cashWallet, bankWallet } = await setupFreshDepot({ cash: 1_000_000, bank: 200_000 });
    const today = toWibDateKey();

    await transferWallet(ownerId, {
      source_wallet_id: cashWallet.id,
      destination_wallet_id: bankWallet.id,
      amount: 500_000,
      transfer_date: wibDateInputToIso(today, '15:00'),
      notes: 'Setor ke rekening',
    });

    const newCash = (await db.wallets.get(cashWallet.id))!;
    const newBank = (await db.wallets.get(bankWallet.id))!;
    const report = await generateFullReport(ownerId, today, today);

    expect(newCash.current_balance).toBe(500_000);
    expect(newBank.current_balance).toBe(700_000);
    expect(report.summary.totalSaldoWallet).toBe(1_200_000);
    expect(report.summary.omzet).toBe(0);
    expect(report.summary.uangMasuk).toBe(0);
    expect(report.summary.pengeluaranOperasional).toBe(0);
  });

  it('TEST 7 — EXPENSE: Record Rp50,000 gasoline expense from cash', async () => {
    const { ownerId, cashWallet, categories } = await setupFreshDepot({ cash: 300_000 });
    const bensin = categories.find((c) => c.name === 'Bensin')!;
    const today = toWibDateKey();

    await recordExpense(ownerId, {
      category_id: bensin.id,
      wallet_id: cashWallet.id,
      amount: 50_000,
      expense_date: wibDateInputToIso(today, '11:00'),
      description: 'Bensin motor antar',
    });

    const updatedCash = (await db.wallets.get(cashWallet.id))!;
    const report = await generateFullReport(ownerId, today, today);

    expect(updatedCash.current_balance).toBe(250_000);
    expect(report.summary.pengeluaranOperasional).toBe(50_000);
    expect(report.expenseCategoryRows[0].kind).toBe('operational');
  });

  it('TEST 8 — OFFLINE TRANSACTION: Saves locally as Pending, syncs once without duplicates on reconnect', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ cash: 0 });
    const today = toWibDateKey();

    // Simulate offline
    syncEngine.setOnlineOverride(false);
    const processedKeys = new Set<string>();
    const serverSales: string[] = [];

    const mockTransport: SyncTransport = {
      isReady: () => true,
      async dispatch(item: SyncQueueItem) {
        if (!processedKeys.has(item.idempotency_key)) {
          processedKeys.add(item.idempotency_key);
          if (item.operation_type === 'create_sale') {
            serverSales.push(item.entity_id);
          }
        }
        return { ok: true };
      },
      async pullAll() {},
    };
    syncEngine.setTransport(mockTransport);

    const { sale } = await createSale(ownerId, {
      customer_id: null,
      transaction_date: wibDateInputToIso(today, '14:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 4, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 20_000,
      wallet_id: cashWallet.id,
      due_date: null,
    });

    // While offline -> must stay pending
    const snapOffline = await syncEngine.getSnapshot();
    expect(snapOffline.pendingCount).toBe(1);
    expect(serverSales.length).toBe(0);

    // Reconnect and flush
    syncEngine.setOnlineOverride(true);
    const res = await syncEngine.flushQueue();
    expect(res.synced).toBe(1);

    // Second flush must NOT create duplicates
    await syncEngine.flushQueue();
    const snapOnline = await syncEngine.getSnapshot();
    expect(snapOnline.pendingCount).toBe(0);
    expect(serverSales).toEqual([sale.id]);
  });

  it('TEST 9 — INVENTORY: Initial filled gallons 30, sell 10 -> 20 remaining + movement logged', async () => {
    const { ownerId, cashWallet, product } = await setupFreshDepot({ filled: 30 });
    const today = toWibDateKey();

    await createSale(ownerId, {
      customer_id: null,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 50_000,
      wallet_id: cashWallet.id,
      due_date: null,
      deduct_filled_stock: true,
    });

    const filledInv = (await db.inventory
      .where('owner_id')
      .equals(ownerId)
      .filter((i) => i.item_type === 'filled_gallon')
      .first())!;
    const movs = await db.inventory_movements.where('inventory_id').equals(filledInv.id).toArray();

    expect(filledInv.current_quantity).toBe(20);
    expect(movs.some((m) => m.movement_type === 'sale' && m.quantity === -10)).toBe(true);
  });

  it('TEST 10 — REPORTING: Strict revenue, cash received, transfers, capital, prive & ledger reconciliation', async () => {
    const { ownerId, cashWallet, bankWallet, product, categories } = await setupFreshDepot({
      cash: 100_000,
      bank: 50_000,
      filled: 100,
    });
    const cust = await createCustomer(ownerId, { name: 'Warung Maju', phone: '081333444555' });
    const today = toWibDateKey();

    // 1. Cash sale: 10 galon = Rp50,000
    await createSale(ownerId, {
      customer_id: null,
      transaction_date: wibDateInputToIso(today, '09:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 10, unit_price: 5000 }],
      discount: 0,
      payment_method: 'cash',
      paid_amount: 50_000,
      wallet_id: cashWallet.id,
      due_date: null,
    });

    // 2. Credit/partial sale: 20 galon = Rp100,000, DP Rp40,000 -> Piutang Rp60,000
    const { receivable } = await createSale(ownerId, {
      customer_id: cust.id,
      transaction_date: wibDateInputToIso(today, '10:00'),
      items: [{ product_id: product.id, product_name: product.name, quantity: 20, unit_price: 5000 }],
      discount: 0,
      payment_method: 'partial',
      paid_amount: 40_000,
      wallet_id: cashWallet.id,
      due_date: today,
    });

    // 3. Debt payment: Rp60,000 via Bank (must NOT double count revenue)
    await collectDebtPayment(ownerId, {
      customer_id: cust.id,
      wallet_id: bankWallet.id,
      payment_method: 'bank_transfer',
      payment_date: wibDateInputToIso(today, '11:00'),
      amount: 60_000,
      allocations: [{ receivable_id: receivable!.id, amount: 60_000 }],
    });

    // 4. Operational expense: Rp25,000 Bensin from Cash
    const bensin = categories.find((c) => c.name === 'Bensin')!;
    await recordExpense(ownerId, {
      category_id: bensin.id,
      wallet_id: cashWallet.id,
      amount: 25_000,
      expense_date: wibDateInputToIso(today, '12:00'),
      description: 'Bensin',
    });

    // 5. Prive out (Equity, NOT operational expense): Rp30,000 from Cash
    const prive = categories.find((c) => c.kind === 'equity')!;
    await recordExpense(ownerId, {
      category_id: prive.id,
      wallet_id: cashWallet.id,
      amount: 30_000,
      expense_date: wibDateInputToIso(today, '13:00'),
      description: 'Keperluan pribadi pemilik',
    });

    // 6. Capital injection (NOT revenue): Rp200,000 to Bank
    await recordWalletIncome(ownerId, {
      wallet_id: bankWallet.id,
      transaction_type: 'capital_in',
      amount: 200_000,
      transaction_date: wibDateInputToIso(today, '14:00'),
      description: 'Modal tambahan',
    });

    // 7. Transfer Rp50,000 Cash -> Bank (NOT revenue or expense)
    await transferWallet(ownerId, {
      source_wallet_id: cashWallet.id,
      destination_wallet_id: bankWallet.id,
      amount: 50_000,
      transfer_date: wibDateInputToIso(today, '15:00'),
    });

    const report = await generateFullReport(ownerId, today, today);

    // Omzet = 50,000 + 100,000 = 150,000 (debt collection, capital, transfer excluded!)
    expect(report.summary.omzet).toBe(150_000);
    // Cash received from payments = 50,000 + 40,000 + 60,000 = 150,000
    expect(report.summary.uangMasuk).toBe(150_000);
    // Operational expenses = 25,000 ONLY (prive & transfer excluded!)
    expect(report.summary.pengeluaranOperasional).toBe(25_000);
    expect(report.summary.pengeluaranPrive).toBe(30_000);
    expect(report.summary.modalMasuk).toBe(200_000);
    expect(report.summary.totalPiutangSaatIni).toBe(0);

    // Cash expected: 100,000 + 50,000 + 40,000 - 25,000 - 30,000 - 50,000 = 85,000
    // Bank expected: 50,000 + 60,000 + 200,000 + 50,000 = 360,000
    // Total expected: 445,000
    expect(report.summary.totalSaldoWallet).toBe(445_000);

    for (const row of report.walletRows) {
      expect(row.ledgerMatches).toBe(true);
      const check = await verifyWalletLedgerIntegrity(row.wallet.id);
      expect(check.matches).toBe(true);
    }

    // Reconstruct directly from financial helper
    const allTxs = await db.wallet_transactions.where('owner_id').equals(ownerId).toArray();
    const wallets = await db.wallets.where('owner_id').equals(ownerId).toArray();
    for (const w of wallets) {
      expect(reconstructWalletBalance(w, allTxs)).toBe(w.current_balance);
    }

    // Check profit disclaimer when COGS = 0
    const summaryDirect = calculateFinancialSummary({
      sales: await db.sales.toArray(),
      saleItems: await db.sale_items.toArray(),
      payments: await db.payments.toArray(),
      receivables: await db.receivables.toArray(),
      expenses: await db.expenses.toArray(),
      expenseCategories: await db.expense_categories.toArray(),
      wallets,
      walletTransactions: allTxs,
      settings: (await db.app_settings.toArray())[0] ?? null,
      startDate: today,
      endDate: today,
    });
    expect(summaryDirect.hasCogsConfigured).toBe(false);
    expect(summaryDirect.estimasiLaba).toBe(125_000);
    expect(summaryDirect.profitDisclaimer).toContain('sebelum biaya produksi/HPP');
  });
});
