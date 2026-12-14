import { db } from '../data/dexieDb';
import {
  buildDailyChartSeries,
  calculateFinancialSummary,
  reconstructWalletBalance,
  type DailySeriesPoint,
  type FinancialSummary,
} from '../domain/finance';
import { getReceivableStatusLabel } from '../domain/reminders';
import type { Expense, InventoryItem, Receivable, Sale, Wallet } from '../domain/types';
import { formatDateDDMMYYYY, isDateInRange, toWibDateKey } from '../lib/date';
import { toRupiahInt } from '../lib/format';

export interface CustomerReportRow {
  customerId: string;
  name: string;
  phone: string;
  transactions: number;
  totalPurchases: number;
  totalPayments: number;
  outstandingDebt: number;
}

export interface ReceivableReportRow {
  receivableId: string;
  invoiceNumber: string;
  customerName: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  dueDate: string;
  statusLabel: string;
  raw: Receivable;
}

export interface WalletReportRow {
  wallet: Wallet;
  totalIn: number;
  totalOut: number;
  reconstructedBalance: number;
  ledgerMatches: boolean;
}

export interface ExpenseCategoryRow {
  categoryId: string;
  categoryName: string;
  kind: 'operational' | 'equity' | 'financing';
  count: number;
  totalAmount: number;
}

export interface InventoryReportRow {
  item: InventoryItem;
  label: string;
  totalIn: number;
  totalOut: number;
}

export interface FullReportData {
  startDate: string;
  endDate: string;
  summary: FinancialSummary;
  dailySeries: DailySeriesPoint[];
  salesRows: Array<Sale & { customerName: string; gallonQty: number }>;
  customerRows: CustomerReportRow[];
  receivableRows: ReceivableReportRow[];
  walletRows: WalletReportRow[];
  expenseCategoryRows: ExpenseCategoryRow[];
  expenseItems: Array<Expense & { categoryName: string; categoryKind: string; walletName: string }>;
  inventoryRows: InventoryReportRow[];
}

export async function generateFullReport(
  ownerId: string,
  startDate: string,
  endDate: string,
): Promise<FullReportData> {
  const [
    settings,
    customers,
    sales,
    saleItems,
    payments,
    receivables,
    expenseCategories,
    expenses,
    wallets,
    walletTransactions,
    inventory,
    inventoryMovements,
  ] = await Promise.all([
    db.app_settings.where('owner_id').equals(ownerId).first(),
    db.customers.where('owner_id').equals(ownerId).toArray(),
    db.sales.where('owner_id').equals(ownerId).toArray(),
    db.sale_items.where('owner_id').equals(ownerId).toArray(),
    db.payments.where('owner_id').equals(ownerId).toArray(),
    db.receivables.where('owner_id').equals(ownerId).toArray(),
    db.expense_categories.where('owner_id').equals(ownerId).toArray(),
    db.expenses.where('owner_id').equals(ownerId).toArray(),
    db.wallets.where('owner_id').equals(ownerId).toArray(),
    db.wallet_transactions.where('owner_id').equals(ownerId).toArray(),
    db.inventory.where('owner_id').equals(ownerId).toArray(),
    db.inventory_movements.where('owner_id').equals(ownerId).toArray(),
  ]);

  const summary = calculateFinancialSummary({
    sales,
    saleItems,
    payments,
    receivables,
    expenses,
    expenseCategories,
    wallets,
    walletTransactions,
    settings: settings ?? null,
    startDate,
    endDate,
  });

  const endKey = endDate || toWibDateKey();
  const startMs = Date.parse(`${startDate || endKey}T00:00:00Z`);
  const endMs = Date.parse(`${endKey}T00:00:00Z`);
  const spanDays =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(7, Math.min(31, Math.round((endMs - startMs) / 86_400_000) + 1))
      : 7;

  const dailySeries = buildDailyChartSeries({
    days: spanDays,
    endDateKey: endKey,
    sales,
    saleItems,
    payments,
    expenses,
    expenseCategories,
  });

  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const saleMap = new Map(sales.map((s) => [s.id, s]));
  const categoryMap = new Map(expenseCategories.map((c) => [c.id, c]));
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  const saleQtyMap = new Map<string, number>();
  for (const si of saleItems) {
    saleQtyMap.set(si.sale_id, (saleQtyMap.get(si.sale_id) ?? 0) + si.quantity);
  }

  const salesRows = sales
    .filter((s) => isDateInRange(s.transaction_date, startDate, endDate))
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))
    .map((s) => ({
      ...s,
      customerName: s.customer_id ? customerMap.get(s.customer_id)?.name ?? 'Pelanggan' : 'Pelanggan Umum',
      gallonQty: saleQtyMap.get(s.id) ?? 0,
    }));

  const customerRows: CustomerReportRow[] = customers
    .map((c) => {
      const cSales = sales.filter((s) => s.customer_id === c.id && s.status === 'completed');
      const cPays = payments.filter((p) => p.customer_id === c.id && p.status === 'valid');
      const cDebt = receivables
        .filter(
          (r) =>
            r.customer_id === c.id &&
            (r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue'),
        )
        .reduce((sum, r) => sum + toRupiahInt(r.outstanding_amount), 0);
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        transactions: cSales.length,
        totalPurchases: cSales.reduce((sum, s) => sum + toRupiahInt(s.total_amount), 0),
        totalPayments: cPays.reduce((sum, p) => sum + toRupiahInt(p.amount), 0),
        outstandingDebt: cDebt,
      };
    })
    .sort((a, b) => b.outstandingDebt - a.outstandingDebt);

  const receivableRows: ReceivableReportRow[] = receivables
    .filter((r) => r.status !== 'void')
    .sort((a, b) => b.outstanding_amount - a.outstanding_amount)
    .map((r) => ({
      receivableId: r.id,
      invoiceNumber: saleMap.get(r.sale_id)?.invoice_number ?? '-',
      customerName: customerMap.get(r.customer_id)?.name ?? 'Pelanggan',
      totalAmount: toRupiahInt(r.total_amount),
      paidAmount: toRupiahInt(r.paid_amount),
      outstandingAmount: toRupiahInt(r.outstanding_amount),
      dueDate: r.due_date ? formatDateDDMMYYYY(r.due_date) : 'Tanpa jatuh tempo',
      statusLabel: getReceivableStatusLabel(r.status),
      raw: r,
    }));

  const walletRows: WalletReportRow[] = wallets.map((w) => {
    const wTxsInRange = walletTransactions.filter(
      (tx) => tx.wallet_id === w.id && isDateInRange(tx.transaction_date, startDate, endDate),
    );
    const totalIn = wTxsInRange
      .filter((t) => t.direction === 'in')
      .reduce((s, t) => s + toRupiahInt(t.amount), 0);
    const totalOut = wTxsInRange
      .filter((t) => t.direction === 'out')
      .reduce((s, t) => s + toRupiahInt(t.amount), 0);
    const reconstructedBalance = reconstructWalletBalance(w, walletTransactions);
    return {
      wallet: w,
      totalIn,
      totalOut,
      reconstructedBalance,
      ledgerMatches: reconstructedBalance === toRupiahInt(w.current_balance),
    };
  });

  const validExpensesInRange = expenses
    .filter((e) => e.status === 'valid' && isDateInRange(e.expense_date, startDate, endDate))
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date));

  const catGroupMap = new Map<string, ExpenseCategoryRow>();
  const expenseItems = validExpensesInRange.map((e) => {
    const cat = categoryMap.get(e.category_id);
    const wallet = walletMap.get(e.wallet_id);
    const catId = e.category_id;
    const prev = catGroupMap.get(catId) ?? {
      categoryId: catId,
      categoryName: cat?.name ?? 'Lainnya',
      kind: cat?.kind ?? 'operational',
      count: 0,
      totalAmount: 0,
    };
    prev.count += 1;
    prev.totalAmount += toRupiahInt(e.amount);
    catGroupMap.set(catId, prev);

    return {
      ...e,
      categoryName: cat?.name ?? 'Lainnya',
      categoryKind: cat?.kind ?? 'operational',
      walletName: wallet?.name ?? 'Wallet',
    };
  });

  const expenseCategoryRows = Array.from(catGroupMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);

  const inventoryRows: InventoryReportRow[] = inventory.map((inv) => {
    const movs = inventoryMovements.filter(
      (m) => m.inventory_id === inv.id && isDateInRange(m.created_at, startDate, endDate),
    );
    const totalIn = movs.filter((m) => m.quantity > 0).reduce((s, m) => s + m.quantity, 0);
    const totalOut = movs.filter((m) => m.quantity < 0).reduce((s, m) => s + Math.abs(m.quantity), 0);
    return {
      item: inv,
      label: inv.item_type === 'filled_gallon' ? 'Galon Isi' : 'Galon Kosong',
      totalIn,
      totalOut,
    };
  });

  return {
    startDate,
    endDate,
    summary,
    dailySeries,
    salesRows,
    customerRows,
    receivableRows,
    walletRows,
    expenseCategoryRows,
    expenseItems,
    inventoryRows,
  };
}
