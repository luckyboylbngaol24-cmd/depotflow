import {
  AlertTriangle,
  ChevronDown,
  CloudCheck,
  CloudOff,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/Dialog';
import { clearAllDepotTables, db } from '../data/dexieDb';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { AppShell } from '../layouts/AppShell';
import { formatDateTimeWIB } from '../lib/date';
import {
  formatBytes,
  getStoragePersistenceStatus,
  requestPersistentStorage,
  type StoragePersistenceStatus,
} from '../lib/storagePersistence';
import { clearLocalAuthFlags } from '../services/authService';
import { exportFullBackupJson, restoreFullBackupJson, shareBackupJson } from '../services/exportService';
import { seedExplicitDemoData } from '../services/setupService';
import { useSync } from '../sync/SyncContext';
import { syncEngine } from '../sync/syncEngine';

export const BackupSyncPage: React.FC = () => {
  const { session, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';
  const settings = useAppSettings(ownerId);
  const {
    isOnline,
    isSyncing,
    cloudConfigured,
    pendingCount,
    failedCount,
    lastSyncedAt,
    lastError,
    syncNow,
    retryAllFailed,
  } = useSync();

  const localCounts = useLiveQuery(async () => {
    if (!ownerId) return { sales: 0, customers: 0, expenses: 0 };
    const [sales, customers, expenses] = await Promise.all([
      db.sales.where('owner_id').equals(ownerId).count(),
      db.customers.where('owner_id').equals(ownerId).count(),
      db.expenses.where('owner_id').equals(ownerId).count(),
    ]);
    return { sales, customers, expenses };
  }, [ownerId]) ?? { sales: 0, customers: 0, expenses: 0 };

  const queueItems = useLiveQuery(async () => {
    const all = await db.sync_queue.toArray();
    return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, []) ?? [];

  const syncLogs = useLiveQuery(async () => {
    const all = await db.sync_logs.toArray();
    return all.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  }, []) ?? [];

  const auditLogs = useLiveQuery(async () => {
    const all = await db.audit_logs.toArray();
    return all.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  }, []) ?? [];

  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    void getStoragePersistenceStatus().then(setStorageStatus);
  }, []);

  const handleRequestPersist = async () => {
    setRequestingPersist(true);
    try {
      const updated = await requestPersistentStorage();
      setStorageStatus(updated);
      if (updated.isPersisted) {
        showToast('Storage browser berhasil dikunci permanen.');
      } else {
        showToast('Browser belum mengizinkan kunci otomatis. Pasang ke Home Screen agar lebih aman.', 'info');
      }
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleSyncNow = async () => {
    const res = await syncNow();
    if (!cloudConfigured) {
      showToast('Supabase belum dihubungkan di .env — data tetap aman tersimpan di perangkat.', 'info');
    } else if (!isOnline) {
      showToast('Sedang offline. Antrean akan otomatis tersinkron saat internet kembali.', 'warning');
    } else if (res.failed > 0) {
      showToast(`${res.synced} berhasil, ${res.failed} gagal sinkron.`, 'error');
    } else {
      showToast(`Sinkronisasi selesai (${res.synced} item dikirim).`);
    }
  };

  const handlePullServer = async () => {
    setPulling(true);
    try {
      const res = await syncEngine.pullFromServer(ownerId);
      if (res.ok) showToast('Data terbaru berhasil ditarik dari cloud!');
      else showToast(res.error || 'Gagal menarik data server.', 'warning');
    } finally {
      setPulling(false);
    }
  };

  const handleShareBackup = async () => {
    setSharing(true);
    try {
      const res = await shareBackupJson(ownerId);
      if (res.method === 'share') {
        showToast('Pilih "Save to Files" atau iCloud Drive untuk menyimpan cadangan.');
      } else if (res.method === 'download') {
        showToast('File backup JSON berhasil diunduh!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat backup.', 'error');
    } finally {
      setSharing(false);
    }
  };

  const handleBackupDownload = async () => {
    await exportFullBackupJson(ownerId);
    showToast('File backup JSON berhasil diunduh!');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result === 'string') {
          await restoreFullBackupJson(reader.result, session);
          showToast('Data backup berhasil dipulihkan!');
          await refreshAuth();
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memulihkan backup.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadDemo = async () => {
    try {
      await seedExplicitDemoData(ownerId);
      showToast('Data Contoh (Demo) ditambahkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data demo.', 'error');
    }
  };

  const handleResetAll = async () => {
    await clearAllDepotTables();
    clearLocalAuthFlags();
    setConfirmReset(false);
    await refreshAuth();
    showToast('Seluruh data lokal dibersihkan. Silakan setup ulang.');
  };

  const backupIsOverdue =
    localCounts.sales > 0 &&
    (!settings?.last_backup_at || Date.now() - Date.parse(settings.last_backup_at) > 7 * 86400_000);

  const cloudSyncCards = (
    <>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                !isOnline
                  ? 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300'
                  : failedCount > 0
                    ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400'
                    : 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
              }`}
            >
              {isOnline ? <CloudCheck className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                {!isOnline
                  ? 'Status: Offline'
                  : isSyncing
                    ? 'Status: Sedang Menyinkronkan...'
                    : failedCount > 0
                      ? 'Status: Sinkronisasi Gagal'
                      : cloudConfigured
                        ? pendingCount > 0
                          ? 'Status: Menunggu Sinkronisasi'
                          : 'Status: Online & Tersinkron'
                        : 'Status: Mode Lokal Penuh'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#98989D]">
                Antrean sync cloud: <strong>{pendingCount}</strong> · Gagal/konflik: <strong>{failedCount}</strong>
              </p>
            </div>
          </div>
        </div>

        {!cloudConfigured && (
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-3 text-xs leading-relaxed text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-400/12 dark:text-indigo-300">
            Saat ini aplikasi berjalan 100% lokal (tanpa server cloud Supabase). Semua transaksi tersimpan langsung di IndexedDB perangkat ini.
          </div>
        )}

        {lastError && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-500/12 p-3 text-xs text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{lastError}</span>
          </div>
        )}

        {cloudConfigured && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleSyncNow} loading={isSyncing}>
              <RefreshCw className="h-4 w-4" />
              Sinkronkan Sekarang
            </Button>
            {failedCount > 0 && (
              <Button size="sm" variant="secondary" onClick={() => void retryAllFailed()}>
                <RotateCcw className="h-4 w-4" />
                Ulangi yang Gagal
              </Button>
            )}
            {isOnline && (
              <Button size="sm" variant="outline" onClick={handlePullServer} loading={pulling}>
                Tarik Data Server
              </Button>
            )}
          </div>
        )}
        {lastSyncedAt && (
          <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Terakhir sinkron: {formatDateTimeWIB(lastSyncedAt)}</p>
        )}
      </Card>

      <Card className="space-y-2.5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
          Antrean Sinkronisasi Cloud ({queueItems.filter((q) => q.status !== 'synced').length} aktif)
        </h2>
        {queueItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#98989D]">Antrean kosong.</p>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {queueItems.slice(0, 15).map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-[#F5F5F7]">{q.operation_type}</span>
                    <Badge
                      variant={
                        q.status === 'synced'
                          ? 'success'
                          : q.status === 'failed' || q.status === 'conflict'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {q.status}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    Key: {q.idempotency_key.slice(0, 8)}... · {formatDateTimeWIB(q.created_at)}
                  </p>
                  {q.last_error && <p className="text-[11px] text-rose-600 dark:text-rose-400">{q.last_error}</p>}
                </div>
                {q.status !== 'synced' && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => void syncEngine.retryFailedItem(q.id)}
                      className="rounded-lg p-1.5 text-indigo-600 hover:bg-[#3730A3]/12 dark:bg-indigo-400/15 dark:text-indigo-400"
                      title="Ulangi"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void syncEngine.discardQueueItem(q.id)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/12 dark:bg-rose-400/15 dark:text-rose-400"
                      title="Hapus antrean"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );

  return (
    <AppShell title="Penyimpanan & Backup" subtitle="Perlindungan data lokal, cadangan JSON & status perangkat" showBack backTo="/more">
      <div className="space-y-4">
        {/* Card 1: Local Persistence Protection Status */}
        <Card className="space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  storageStatus?.isPersisted || storageStatus?.isStandalone
                    ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                    : 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                }`}
              >
                {storageStatus?.isPersisted || storageStatus?.isStandalone ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <HardDrive className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                  Status Penyimpanan Lokal (Anti-Reset)
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">
                  {localCounts.sales} transaksi · {localCounts.customers} pelanggan · {localCounts.expenses} pengeluaran
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-black/[0.06] text-xs dark:divide-white/[0.08]">
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-medium text-slate-600 dark:text-[#AEAEB2]">Mode Data</span>
              <span className="font-bold text-slate-900 dark:text-[#F5F5F7]">
                {cloudConfigured ? 'Hybrid (Lokal + Cloud)' : '100% Lokal (IndexedDB)'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-medium text-slate-600 dark:text-[#AEAEB2]">Perlindungan Storage</span>
              <Badge variant={storageStatus?.isPersisted ? 'success' : 'warning'}>
                {storageStatus?.isPersisted ? 'Permanen (Persisted)' : 'Standar Browser'}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-medium text-slate-600 dark:text-[#AEAEB2]">Lingkungan iOS / PWA</span>
              <Badge variant={storageStatus?.isStandalone ? 'success' : 'warning'}>
                {storageStatus?.isStandalone ? 'Terpasang di Home Screen' : 'Tab Browser'}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-medium text-slate-600 dark:text-[#AEAEB2]">Pemakaian Storage</span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-[#F5F5F7]">
                {formatBytes(storageStatus?.usageBytes ?? null)} / {formatBytes(storageStatus?.quotaBytes ?? null)}
              </span>
            </div>
          </div>

          {!storageStatus?.isPersisted && storageStatus?.supportsPersist && (
            <Button
              size="sm"
              variant="secondary"
              fullWidth
              onClick={handleRequestPersist}
              loading={requestingPersist}
            >
              <ShieldCheck className="h-4 w-4" />
              Kunci Storage Permanen
            </Button>
          )}

          {storageStatus && !storageStatus.isStandalone && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <div>
                <strong>Penting untuk iPhone:</strong> Data di <em>Tab Browser</em> Safari bisa terhapus otomatis jika tidak dibuka selama 7 hari. Pasang ke <strong>Home Screen</strong> (Share → Add to Home Screen) lalu selalu buka dari ikon Home Screen.
                {localCounts.sales > 0 && (
                  <span> Jika sudah ada data di tab ini, unduh dulu Backup JSON di bawah lalu pulihkan di ikon Home Screen.</span>
                )}
              </div>
            </div>
          )}
        </Card>

        {/* Card 2: Backup & Restore JSON */}
        <Card className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Backup & Pulihkan Data (JSON)</h2>
              <p className="text-xs text-slate-500 dark:text-[#98989D]">
                Backup terakhir:{' '}
                {settings?.last_backup_at ? formatDateTimeWIB(settings.last_backup_at) : 'Belum pernah backup'}
              </p>
            </div>
            {backupIsOverdue && <Badge variant="warning">Perlu Backup</Badge>}
          </div>

          <Button fullWidth onClick={handleShareBackup} loading={sharing}>
            <Share2 className="h-4 w-4" />
            Simpan / Bagikan Backup (iCloud / Files / WA)
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={handleBackupDownload}>
              <Download className="h-4 w-4" />
              Unduh File (.json)
            </Button>
            <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-black/[0.08] bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-black/[0.03] dark:border-white/[0.12] dark:bg-[#1C1C1E] dark:text-[#F5F5F7] dark:hover:bg-white/[0.06]">
              <Upload className="h-4 w-4" />
              Pulihkan File (.json)
              <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </Card>

        {/* Cloud Sync & Queue (Expanded if cloud configured, collapsed otherwise) */}
        {cloudConfigured ? (
          cloudSyncCards
        ) : (
          <details className="ios-card group rounded-[20px] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
              <span>Sinkronisasi Cloud & Antrean (Opsional — Supabase)</span>
              <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180 dark:text-[#98989D]" />
            </summary>
            <div className="mt-3 space-y-4">{cloudSyncCards}</div>
          </details>
        )}

        {/* Sync & Audit Logs */}
        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
            Log Sinkronisasi & Audit ({syncLogs.length + auditLogs.length})
          </h2>
          <div className="max-h-56 divide-y divide-black/[0.06] overflow-y-auto text-xs dark:divide-white/[0.08]">
            {auditLogs.map((a) => (
              <div key={a.id} className="py-2">
                <span className="font-bold text-slate-900 dark:text-[#F5F5F7]">
                  [Audit] {a.entity_type}.{a.action}
                </span>{' '}
                <span className="text-slate-500 dark:text-[#98989D]">· {formatDateTimeWIB(a.created_at)}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Demo & Reset Tools */}
        <Card className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Simulasi Demo & Reset Lokal</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={handleLoadDemo}>
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Muat Data Contoh (Demo)
            </Button>
            <Button variant="danger" onClick={() => setConfirmReset(true)}>
              <Trash2 className="h-4 w-4" />
              Reset Semua Data Lokal
            </Button>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={handleResetAll}
        variant="danger"
        title="Hapus Semua Data Lokal?"
        description="Tindakan ini menghapus seluruh database IndexedDB di perangkat ini dan mengembalikan ke halaman Setup Awal. Pastikan Anda sudah menyimpan Backup JSON terlebih dahulu."
        requireConfirmWord="HAPUS"
        confirmLabel="Ya, Reset Data Lokal"
      />
    </AppShell>
  );
};
