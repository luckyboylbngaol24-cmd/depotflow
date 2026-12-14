import { AlertTriangle, CloudCheck, CloudOff, CloudUpload, RefreshCw } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { useSync } from '../sync/SyncContext';

export const SyncStatusPill: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isOnline, isSyncing, cloudConfigured, pendingCount, failedCount } = useSync();

  let label = 'Tersinkron';
  let tone = 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300';
  let Icon = CloudCheck;

  if (!isOnline) {
    Icon = CloudOff;
    tone = 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300';
    label = pendingCount > 0 ? `Offline · ${pendingCount}` : 'Offline';
  } else if (isSyncing) {
    Icon = RefreshCw;
    tone = 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300';
    label = 'Menyinkronkan...';
  } else if (failedCount > 0) {
    Icon = AlertTriangle;
    tone = 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300';
    label = `Gagal (${failedCount})`;
  } else if (!cloudConfigured) {
    Icon = CloudUpload;
    tone = 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.1] dark:text-[#AEAEB2]';
    label = pendingCount > 0 ? `Lokal · ${pendingCount}` : 'Mode Lokal';
  } else if (pendingCount > 0) {
    Icon = CloudUpload;
    tone = 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300';
    label = `Antrean (${pendingCount})`;
  }

  return (
    <Link
      to="/backup-sync"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11.5px] font-semibold transition-opacity hover:opacity-85',
        tone,
      )}
      title="Status sinkronisasi & backup"
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', isSyncing && 'animate-spin')} />
      {!compact && <span className="max-w-[132px] truncate">{label}</span>}
    </Link>
  );
};
