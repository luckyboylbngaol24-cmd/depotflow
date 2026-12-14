import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { db } from '../data/dexieDb';
import { generateUUID, hashPasswordLocal } from '../lib/crypto';
import { formatDateDDMMYYYY, toWibDateKey } from '../lib/date';
import { formatIDR } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';
import { saveLocalSessionCache, type AuthSessionState } from './authService';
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

const RESTORABLE_TABLES = [
  'profiles',
  'app_settings',
  'customers',
  'products',
  'wallets',
  'sales',
  'sale_items',
  'payments',
  'payment_allocations',
  'receivables',
  'expense_categories',
  'expenses',
  'wallet_transactions',
  'wallet_transfers',
  'cash_reconciliations',
  'inventory',
  'inventory_movements',
  'delivery_orders',
  'notifications',
  'notification_preferences',
] as const;

export async function buildBackupJsonPayload(
  ownerId: string,
): Promise<{ json: string; filename: string; exportedAt: string }> {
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

  return {
    json: JSON.stringify(payload, null, 2),
    filename: `DepotFlow-Backup-${toWibDateKey()}.json`,
    exportedAt: now,
  };
}

export async function exportFullBackupJson(ownerId: string): Promise<string> {
  const { json, filename, exportedAt } = await buildBackupJsonPayload(ownerId);
  downloadBlob(new Blob([json], { type: 'application/json' }), filename);
  return exportedAt;
}

export async function shareBackupJson(
  ownerId: string,
): Promise<{ method: 'share' | 'download' | 'cancelled'; exportedAt: string }> {
  const { json, filename, exportedAt } = await buildBackupJsonPayload(ownerId);

  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    const file = new File([json], filename, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'Backup DepotFlow',
          text: 'Cadangan data lokal DepotFlow (simpan ke Files / iCloud Drive).',
          files: [file],
        });
        return { method: 'share', exportedAt };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return { method: 'cancelled', exportedAt };
        }
        // Fallback ke unduhan file standar jika share sheet gagal
      }
    }
  }

  downloadBlob(new Blob([json], { type: 'application/json' }), filename);
  return { method: 'download', exportedAt };
}

export async function restoreFullBackupJson(
  jsonText: string,
  currentSession?: AuthSessionState | null,
): Promise<AuthSessionState> {
  const parsed = JSON.parse(jsonText) as {
    version?: number;
    ownerId?: string;
    tables?: Record<string, unknown[]>;
  };
  if (!parsed || parsed.version !== 1 || !parsed.tables || typeof parsed.tables !== 'object') {
    throw new Error('Format file backup DepotFlow tidak valid.');
  }
  const t = parsed.tables;

  let backupOwnerId = typeof parsed.ownerId === 'string' && parsed.ownerId ? parsed.ownerId : '';
  if (!backupOwnerId) {
    for (const key of ['profiles', 'app_settings', 'wallets'] as const) {
      const rows = t[key];
      if (Array.isArray(rows)) {
        const found = rows.find(
          (r) => r && typeof r === 'object' && typeof (r as Record<string, unknown>).owner_id === 'string',
        ) as Record<string, unknown> | undefined;
        if (found && typeof found.owner_id === 'string' && found.owner_id) {
          backupOwnerId = found.owner_id;
          break;
        }
      }
    }
  }

  const targetOwnerId = currentSession?.ownerId || backupOwnerId || generateUUID();
  const { hash: fallbackHash, salt: fallbackSalt } = await hashPasswordLocal(generateUUID());
  const now = new Date().toISOString();

  await db.transaction('rw', db.tables, async () => {
    for (const name of RESTORABLE_TABLES) {
      const tbl = db.tables.find((x) => x.name === name);
      if (tbl) {
        await tbl.clear();
      }
    }
    await db.sync_queue.clear();
    await db.idempotency_records.clear();

    for (const name of RESTORABLE_TABLES) {
      const tbl = db.tables.find((x) => x.name === name);
      const rows = t[name];
      if (tbl && Array.isArray(rows) && rows.length > 0) {
        const remapped = rows.map((row) =>
          row && typeof row === 'object' ? { ...(row as Record<string, unknown>), owner_id: targetOwnerId } : row,
        );
        await tbl.bulkPut(remapped);
      }
    }

    const existingAuth = await db.local_auth.get('owner');
    if (existingAuth) {
      await db.local_auth.update('owner', {
        owner_id: targetOwnerId,
        updated_at: now,
      });
    } else {
      await db.local_auth.put({
        id: 'owner',
        owner_id: targetOwnerId,
        email: 'lokal@depotflow.app',
        password_hash: fallbackHash,
        password_salt: fallbackSalt,
        mode: 'local',
        lock_enabled: false,
        updated_at: now,
      });
    }
  });

  const authRec = await db.local_auth.get('owner');
  const restoredSession: AuthSessionState = {
    ownerId: targetOwnerId,
    email: authRec?.email || currentSession?.email || 'lokal@depotflow.app',
    mode: currentSession?.mode || 'local',
    lockEnabled: authRec?.lock_enabled !== false,
  };
  saveLocalSessionCache(restoredSession);
  await syncEngine.notifyListeners();
  return restoredSession;
}
