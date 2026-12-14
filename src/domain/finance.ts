import { addDaysToWibKey, formatShortDayLabel, isDateInRange, toWibDateKey } from '../lib/date';
import { toRupiahInt } from '../lib/format';
import type {
  AppSettings,
  Expense,
  ExpenseCategory,
  Payment,
  Receivable,
  Sale,
  SaleItem,
  Wallet,
  WalletTransaction,
} from './types';

export interface FinancialSummary {
  omzet: number;
  uangMasuk: number;
  piutangBaru: number;
  pelunasanPiutang: number;
  totalPiutangSaatIni: number;
  pengeluaranOperasional: number;
  pengeluaranPrive: number;
  pembayaranPinjaman: number;
  modalMasuk: number;
  totalSaldoWallet: number;
  totalGalonTerjual: number;
  jumlahTransaksiValid: number;
  estimasiLaba: number;
  hppTotal: number;
  hasCogsConfigured: boolean;
  profitDisclaimer: string;
}

export function calculateSaleTotals(
  items: Array<{ quantity: number; unit_price: number }>,
  discount: number,
): { subtotal: number; discount: number; totalAmount: number; totalGallons: number } {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * toRupiahInt(item.unit_price), 0);
  const safeDiscount = Math.max(0, Math.min(toRupiahInt(discount), subtotal));
  const totalAmount = subtotal - safeDiscount;
  const totalGallons = items.reduce((sum, item) => sum + item.quantity, 0);
  return { subtotal, discount: safeDiscount, totalAmount, totalGallons };
}

/**
 * Rekonstruksi saldo wallet dari initial_balance + seluruh mutasi ledger yang valid.
 */
export function reconstructWalletBalance(wallet: Wallet, transactions: WalletTransaction[]): number {
  const walletTxs = transactions.filter((tx) => tx.wallet_id === wallet.id);
  const net = walletTxs.reduce((acc, tx) => {
    const amt = toRupiahInt(tx.amount);
    return tx.direction === 'in' ? acc + amt : acc - amt;
  }, 0);
  return toRupiahInt(wallet.initial_balance) + net;
}

/**
 * Kalkulasi laporan keuangan sesuai Section 13:
 * - Omzet = penjualan valid setelah diskon (TIDAK termasuk pelunasan utang, modal, atau transfer)
 * - Uang masuk = pembayaran yang benar-benar diterima (penjualan tunai/DP + pelunasan piutang)
 * - Pengeluaran = biaya operasional valid saja (TIDAK termasuk prive, cicilan pinjaman, atau transfer)
 * - Estimasi Laba = menyertakan catatan jujur apabila HPP/biaya produksi per galon belum dimasukkan
 */
export function calculateFinancialSummary(params: {
  sales: Sale[];
  saleItems: SaleItem[];
  payments: Payment[];
  receivables: Receivable[];
  expenses: Expense[];
  expenseCategories: ExpenseCategory[];
  wallets: Wallet[];
  walletTransactions: WalletTransaction[];
  settings: AppSettings | null;
  startDate: string;
  endDate: string;
}): FinancialSummary {
  const {
    sales,
    saleItems,
    payments,
    receivables,
    expenses,
    expenseCategories,
    wallets,
    walletTransactions,
    settings,
    startDate,
    endDate,
  } = params;

  const validSalesInRange = sales.filter(
    (s) => s.status === 'completed' && isDateInRange(s.transaction_date, startDate, endDate),
  );
  const validSaleIds = new Set(validSalesInRange.map((s) => s.id));

  const omzet = validSalesInRange.reduce((sum, s) => sum + toRupiahInt(s.total_amount), 0);
  const totalGalonTerjual = saleItems
    .filter((si) => validSaleIds.has(si.sale_id))
    .reduce((sum, si) => sum + si.quantity, 0);

  const validPaymentsInRange = payments.filter(
    (p) => p.status === 'valid' && isDateInRange(p.payment_date, startDate, endDate),
  );
  const uangMasuk = validPaymentsInRange.reduce((sum, p) => sum + toRupiahInt(p.amount), 0);

  const debtTxsInRange = walletTransactions.filter(
    (tx) =>
      tx.transaction_type === 'debt_payment' &&
      tx.direction === 'in' &&
      isDateInRange(tx.transaction_date, startDate, endDate),
  );
  const pelunasanPiutang = debtTxsInRange.reduce((sum, tx) => sum + toRupiahInt(tx.amount), 0);

  // Piutang baru yang timbul pada periode = total piutang dari transaksi valid pada periode tersebut
  const receivablesInRange = receivables.filter(
    (r) => r.status !== 'void' && validSaleIds.has(r.sale_id),
  );
  const piutangBaru = receivablesInRange.reduce((sum, r) => sum + toRupiahInt(r.total_amount), 0) -
    validSalesInRange
      .filter((s) => receivablesInRange.some((r) => r.sale_id === s.id))
      .reduce((sum, s) => {
        // Pembayaran awal pada saat sale terjadi
        const salePay = payments
          .filter((p) => p.status === 'valid' && p.sale_id === s.id)
          .reduce((ps, p) => ps + toRupiahInt(p.amount), 0);
        return sum + salePay;
      }, 0);

  const totalPiutangSaatIni = receivables
    .filter((r) => r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue')
    .reduce((sum, r) => sum + toRupiahInt(r.outstanding_amount), 0);

  const categoryMap = new Map(expenseCategories.map((c) => [c.id, c]));
  const validExpensesInRange = expenses.filter(
    (e) => e.status === 'valid' && isDateInRange(e.expense_date, startDate, endDate),
  );

  let pengeluaranOperasional = 0;
  let pengeluaranPrive = 0;
  let pembayaranPinjaman = 0;

  for (const exp of validExpensesInRange) {
    const cat = categoryMap.get(exp.category_id);
    const kind = cat?.kind ?? 'operational';
    if (kind === 'equity') {
      pengeluaranPrive += toRupiahInt(exp.amount);
    } else if (kind === 'financing') {
      pembayaranPinjaman += toRupiahInt(exp.amount);
    } else {
      pengeluaranOperasional += toRupiahInt(exp.amount);
    }
  }

  const modalMasuk = walletTransactions
    .filter(
      (tx) =>
        tx.transaction_type === 'capital_in' &&
        tx.direction === 'in' &&
        isDateInRange(tx.transaction_date, startDate, endDate),
    )
    .reduce((sum, tx) => sum + toRupiahInt(tx.amount), 0);

  const totalSaldoWallet = wallets
    .filter((w) => w.is_active)
    .reduce((sum, w) => sum + toRupiahInt(w.current_balance), 0);

  const cogsPerGallon = toRupiahInt(settings?.cogs_per_gallon ?? 0);
  const hasCogsConfigured = cogsPerGallon > 0;
  const hppTotal = cogsPerGallon * totalGalonTerjual;
  const estimasiLaba = omzet - pengeluaranOperasional - hppTotal;

  const profitDisclaimer = hasCogsConfigured
    ? `Estimasi laba sudah memperhitungkan HPP Rp${cogsPerGallon.toLocaleString('id-ID')}/galon dan biaya operasional tercatat.`
    : 'Estimasi laba sebelum biaya produksi/HPP per galon yang belum dimasukkan di Pengaturan.';

  return {
    omzet,
    uangMasuk,
    piutangBaru: Math.max(0, piutangBaru),
    pelunasanPiutang,
    totalPiutangSaatIni,
    pengeluaranOperasional,
    pengeluaranPrive,
    pembayaranPinjaman,
    modalMasuk,
    totalSaldoWallet,
    totalGalonTerjual,
    jumlahTransaksiValid: validSalesInRange.length,
    estimasiLaba,
    hppTotal,
    hasCogsConfigured,
    profitDisclaimer,
  };
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  omzet: number;
  uangMasuk: number;
  pengeluaran: number;
  galon: number;
}

export function buildDailyChartSeries(params: {
  days: number;
  endDateKey?: string;
  sales: Sale[];
  saleItems: SaleItem[];
  payments: Payment[];
  expenses: Expense[];
  expenseCategories: ExpenseCategory[];
}): DailySeriesPoint[] {
  const endKey = params.endDateKey || toWibDateKey();
  const catMap = new Map(params.expenseCategories.map((c) => [c.id, c]));
  const result: DailySeriesPoint[] = [];

  for (let i = params.days - 1; i >= 0; i--) {
    const key = addDaysToWibKey(endKey, -i);
    const daySales = params.sales.filter(
      (s) => s.status === 'completed' && toWibDateKey(s.transaction_date) === key,
    );
    const daySaleIds = new Set(daySales.map((s) => s.id));
    const galon = params.saleItems
      .filter((si) => daySaleIds.has(si.sale_id))
      .reduce((sum, si) => sum + si.quantity, 0);
    const omzet = daySales.reduce((sum, s) => sum + toRupiahInt(s.total_amount), 0);
    const uangMasuk = params.payments
      .filter((p) => p.status === 'valid' && toWibDateKey(p.payment_date) === key)
      .reduce((sum, p) => sum + toRupiahInt(p.amount), 0);
    const pengeluaran = params.expenses
      .filter((e) => {
        if (e.status !== 'valid' || toWibDateKey(e.expense_date) !== key) return false;
        const cat = catMap.get(e.category_id);
        return (cat?.kind ?? 'operational') === 'operational';
      })
      .reduce((sum, e) => sum + toRupiahInt(e.amount), 0);

    result.push({
      dateKey: key,
      label: formatShortDayLabel(key),
      omzet,
      uangMasuk,
      pengeluaran,
      galon,
    });
  }

  return result;
}
