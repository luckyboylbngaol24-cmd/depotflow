import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { db } from '../data/dexieDb';
import { formatDateDDMMYYYY, toWibDateKey } from '../lib/date';
import { formatIDR } from '../lib/format';
import type { FullReportData } from './reportService';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToExcel(report: FullReportData, depotName: string): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['Laporan Keuangan DepotFlow', depotName],
    ['Periode', `${formatDateDDMMYYYY(report.startDate)} - ${formatDateDDMMYYYY(report.endDate)}`],
    [],
    ['Metrik', 'Nilai (IDR)'],
    ['Total Omzet Penjualan Valid', report.summary.omzet],
    ['Total Uang Masuk Diterima', report.summary.uangMasuk],
    ['Pelunasan Piutang Periode Ini', report.summary.pelunasanPiutang],
    ['Total Piutang Aktif Saat Ini', report.summary.totalPiutangSaatIni],
    ['Pengeluaran Operasional', report.summary.pengeluaranOperasional],
    ['Pengambilan Pribadi / Prive', report.summary.pengeluaranPrive],
    ['Modal Masuk', report.summary.modalMasuk],
    ['Total Saldo Seluruh Wallet', report.summary.totalSaldoWallet],
    ['Jumlah Galon Terjual', report.summary.totalGalonTerjual],
    ['Estimasi Laba', report.summary.estimasiLaba],
    ['Catatan Laba', report.summary.profitDisclaimer],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Ringkasan');

  const salesSheet = [
    ['No Invoice', 'Tanggal', 'Pelanggan', 'Galon', 'Total', 'Dibayar', 'Metode', 'Status'],
    ...report.salesRows.map((s) => [
      s.invoice_number,
      formatDateDDMMYYYY(s.transaction_date),
      s.customerName,
      s.gallonQty,
      s.total_amount,
      s.paid_amount,
      s.payment_method,
      s.status === 'void' ? 'Dibatalkan' : 'Selesai',
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(salesSheet), 'Penjualan');

  const recSheet = [
    ['No Invoice', 'Pelanggan', 'Total Tagihan', 'Terbayar', 'Sisa Piutang', 'Jatuh Tempo', 'Status'],
    ...report.receivableRows.map((r) => [
      r.invoiceNumber,
      r.customerName,
      r.totalAmount,
      r.paidAmount,
      r.outstandingAmount,
      r.dueDate,
      r.statusLabel,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(recSheet), 'Piutang');

  const expSheet = [
    ['Tanggal', 'Kategori', 'Jenis', 'Wallet', 'Nominal', 'Keterangan'],
    ...report.expenseItems.map((e) => [
      formatDateDDMMYYYY(e.expense_date),
      e.categoryName,
      e.categoryKind,
      e.walletName,
      e.amount,
      e.description,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expSheet), 'Pengeluaran');

  const walletSheet = [
    ['Wallet', 'Tipe', 'Saldo Awal', 'Masuk (Periode)', 'Keluar (Periode)', 'Saldo Akhir'],
    ...report.walletRows.map((w) => [
      w.wallet.name,
      w.wallet.type,
      w.wallet.initial_balance,
      w.totalIn,
      w.totalOut,
      w.wallet.current_balance,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(walletSheet), 'Wallet');

  const outBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([outBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `DepotFlow-Laporan-${report.startDate}-${report.endDate}.xlsx`,
  );
}

export function exportReportToPDF(report: FullReportData, depotName: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const indigo: [number, number, number] = [67, 56, 202];

  doc.setFillColor(...indigo);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`DepotFlow — ${depotName}`, 14, 12);
  doc.setFontSize(10);
  doc.text(
    `Laporan Keuangan Periode ${formatDateDDMMYYYY(report.startDate)} s/d ${formatDateDDMMYYYY(report.endDate)}`,
    14,
    19,
  );

  doc.setTextColor(32, 43, 41);
  autoTable(doc, {
    startY: 32,
    head: [['Ringkasan Keuangan', 'Nilai']],
    body: [
      ['Omzet Penjualan Valid', formatIDR(report.summary.omzet)],
      ['Uang Masuk Diterima', formatIDR(report.summary.uangMasuk)],
      ['Pelunasan Piutang', formatIDR(report.summary.pelunasanPiutang)],
      ['Total Piutang Aktif', formatIDR(report.summary.totalPiutangSaatIni)],
      ['Pengeluaran Operasional', formatIDR(report.summary.pengeluaranOperasional)],
      ['Prive / Pengambilan Pribadi', formatIDR(report.summary.pengeluaranPrive)],
      ['Total Saldo Wallet', formatIDR(report.summary.totalSaldoWallet)],
      ['Galon Terjual', `${report.summary.totalGalonTerjual} galon`],
      ['Estimasi Laba', formatIDR(report.summary.estimasiLaba)],
    ],
    headStyles: { fillColor: indigo },
    styles: { fontSize: 9 },
  });

  const nextY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFontSize(8);
  doc.setTextColor(91, 107, 104);
  doc.text(`* ${report.summary.profitDisclaimer}`, 14, nextY + 6);

  if (report.walletRows.length > 0) {
    autoTable(doc, {
      startY: nextY + 12,
      head: [['Wallet', 'Masuk', 'Keluar', 'Saldo Saat Ini']],
      body: report.walletRows.map((w) => [
        w.wallet.name,
        formatIDR(w.totalIn),
        formatIDR(w.totalOut),
        formatIDR(w.wallet.current_balance),
      ]),
      headStyles: { fillColor: indigo },
      styles: { fontSize: 9 },
    });
  }

  if (report.receivableRows.filter((r) => r.outstandingAmount > 0).length > 0) {
    const afterWalletY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;
    autoTable(doc, {
      startY: afterWalletY + 8,
      head: [['Pelanggan (Piutang Aktif)', 'Invoice', 'Sisa Tagihan', 'Jatuh Tempo', 'Status']],
      body: report.receivableRows
        .filter((r) => r.outstandingAmount > 0)
        .slice(0, 20)
        .map((r) => [
          r.customerName,
          r.invoiceNumber,
          formatIDR(r.outstandingAmount),
          r.dueDate,
          r.statusLabel,
        ]),
      headStyles: { fillColor: indigo },
      styles: { fontSize: 8.5 },
    });
  }

  doc.save(`DepotFlow-Laporan-${report.startDate}-${report.endDate}.pdf`);
}

export function exportReportToCSV(report: FullReportData): void {
  const headers = ['No Invoice', 'Tanggal', 'Pelanggan', 'Galon', 'Total', 'Dibayar', 'Metode', 'Status'];
  const lines = [
    headers.join(','),
    ...report.salesRows.map((s) =>
      [
        s.invoice_number,
        formatDateDDMMYYYY(s.transaction_date),
        `"${s.customerName.replace(/"/g, '""')}"`,
        s.gallonQty,
        s.total_amount,
        s.paid_amount,
        s.payment_method,
        s.status,
      ].join(','),
    ),
  ];
  const csvContent = '\uFEFF' + lines.join('\n');
  downloadBlob(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `DepotFlow-Transaksi-${report.startDate}-${report.endDate}.csv`,
  );
}

export async function exportFullBackupJson(ownerId: string): Promise<string> {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ownerId,
    tables: {
      profiles: await db.profiles.toArray(),
      app_settings: await db.app_settings.toArray(),
      customers: await db.customers.toArray(),
      products: await db.products.toArray(),
      wallets: await db.wallets.toArray(),
      sales: await db.sales.toArray(),
      sale_items: await db.sale_items.toArray(),
      payments: await db.payments.toArray(),
      payment_allocations: await db.payment_allocations.toArray(),
      receivables: await db.receivables.toArray(),
      expense_categories: await db.expense_categories.toArray(),
      expenses: await db.expenses.toArray(),
      wallet_transactions: await db.wallet_transactions.toArray(),
      wallet_transfers: await db.wallet_transfers.toArray(),
      cash_reconciliations: await db.cash_reconciliations.toArray(),
      inventory: await db.inventory.toArray(),
      inventory_movements: await db.inventory_movements.toArray(),
      delivery_orders: await db.delivery_orders.toArray(),
      notifications: await db.notifications.toArray(),
      notification_preferences: await db.notification_preferences.toArray(),
    },
  };

  const now = new Date().toISOString();
  const settings = await db.app_settings.where('owner_id').equals(ownerId).first();
  if (settings) {
    await db.app_settings.update(settings.id, { last_backup_at: now, updated_at: now });
  }

  const json = JSON.stringify(payload, null, 2);
  downloadBlob(
    new Blob([json], { type: 'application/json' }),
    `DepotFlow-Backup-${toWibDateKey()}.json`,
  );
  return now;
}

export async function restoreFullBackupJson(jsonText: string): Promise<void> {
  const parsed = JSON.parse(jsonText) as {
    version?: number;
    tables?: Record<string, unknown[]>;
  };
  if (!parsed || parsed.version !== 1 || !parsed.tables) {
    throw new Error('Format file backup DepotFlow tidak valid.');
  }
  const t = parsed.tables;

  await db.transaction('rw', db.tables, async () => {
    const tableNames = Object.keys(t);
    for (const name of tableNames) {
      const tbl = db.tables.find((x) => x.name === name);
      if (tbl && Array.isArray(t[name])) {
        await tbl.clear();
        if (t[name].length > 0) {
          await tbl.bulkPut(t[name]);
        }
      }
    }
  });
}
