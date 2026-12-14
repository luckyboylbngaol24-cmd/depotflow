import { AlertTriangle, Bell, BellRing, CheckCheck, Clock, MessageCircle, Smartphone } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { buildWhatsAppReminderUrl, categorizeReceivableForReminder } from '../domain/reminders';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings, useCustomers, useNotifications, useProfile, useReceivables } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatDateDDMMYYYY, formatDateTimeWIB, toWibDateKey } from '../lib/date';
import { formatIDR } from '../lib/format';
import {
  getPushCapabilityReport,
  subscribeToWebPush,
  triggerServerTestPush,
  type PushCapabilityReport,
} from '../lib/pushNotifications';
import { AppShell } from '../layouts/AppShell';
import {
  generateDailyReminders,
  logWhatsAppReminderPrepared,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/reminderService';

type ReminderTab = 'overdue' | 'due_today' | 'upcoming' | 'no_due_date' | 'logs';

export const ReminderCenterPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const profile = useProfile(ownerId);
  const settings = useAppSettings(ownerId);
  const receivables = useReceivables(ownerId) ?? [];
  const customers = useCustomers(ownerId) ?? [];
  const notifications = useNotifications(ownerId) ?? [];

  const [tab, setTab] = useState<ReminderTab>('overdue');
  const [pushStatus, setPushStatus] = useState<PushCapabilityReport | null>(null);
  const [busyPush, setBusyPush] = useState(false);

  const today = toWibDateKey();
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  useEffect(() => {
    void getPushCapabilityReport().then(setPushStatus);
  }, []);

  const buckets = useMemo(() => {
    const overdue: typeof receivables = [];
    const due_today: typeof receivables = [];
    const upcoming: typeof receivables = [];
    const no_due_date: typeof receivables = [];

    for (const r of receivables) {
      const cat = categorizeReceivableForReminder(r, today);
      if (cat === 'overdue') overdue.push(r);
      else if (cat === 'due_today') due_today.push(r);
      else if (cat === 'upcoming') upcoming.push(r);
      else if (cat === 'no_due_date') no_due_date.push(r);
    }
    return { overdue, due_today, upcoming, no_due_date };
  }, [receivables, today]);

  const handleEnablePush = async () => {
    setBusyPush(true);
    try {
      const res = await subscribeToWebPush(ownerId);
      showToast(res.message, res.ok ? 'success' : 'warning');
      setPushStatus(await getPushCapabilityReport());
    } finally {
      setBusyPush(false);
    }
  };

  const handleTestPush = async () => {
    setBusyPush(true);
    try {
      const res = await triggerServerTestPush();
      showToast(res.message, res.ok ? 'success' : 'info');
    } finally {
      setBusyPush(false);
    }
  };

  const handleGenerateNow = async () => {
    const created = await generateDailyReminders(ownerId, { forceRun: true });
    showToast(
      created.length > 0
        ? `${created.length} pengingat harian hari ini dibuat.`
        : 'Semua tagihan aktif hari ini sudah memiliki pengingat.',
      'info',
    );
  };

  const activeList = tab === 'logs' ? [] : buckets[tab];
  const unreadNotifs = notifications.filter((n) => n.status !== 'read').length;

  return (
    <AppShell
      title="Pusat Pengingat"
      subtitle={`Jadwal harian: ${settings?.reminder_time ?? '09:00'} WIB (${
        settings?.reminder_enabled ? 'Aktif' : 'Nonaktif'
      })`}
      showBack
      backTo="/more"
      rightSlot={
        <Link to="/settings">
          <Button size="sm" variant="outline">
            Atur Jam
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        {/* Web Push & iOS Safari PWA Info */}
        <Card className="space-y-2.5 border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Push Notification iPhone & Web</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-indigo-800 dark:text-indigo-200">
                  Pengingat harian dijalankan oleh <strong>Supabase Edge Function + Cron</strong> pada pukul{' '}
                  {settings?.reminder_time ?? '09:00'} WIB (tidak bergantung timer tab browser). Di iPhone Safari,
                  pastikan aplikasi dipasang ke Home Screen agar Web Push aktif.
                </p>
              </div>
            </div>
          </div>

          {pushStatus && !pushStatus.supported && pushStatus.reason && (
            <p className="rounded-xl bg-amber-500/12 dark:bg-amber-400/15 p-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
              {pushStatus.reason}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleEnablePush} loading={busyPush}>
              <BellRing className="h-4 w-4" />
              {pushStatus?.hasSubscription ? 'Perbarui Izin Push' : 'Aktifkan Push Notification'}
            </Button>
            <Button size="sm" variant="outline" onClick={handleGenerateNow}>
              Cek & Buat Pengingat Hari Ini
            </Button>
            {pushStatus?.hasSubscription && (
              <Button size="sm" variant="secondary" onClick={handleTestPush} loading={busyPush}>
                Kirim Push Uji Coba
              </Button>
            )}
          </div>
        </Card>

        {/* Tabs */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {[
            { id: 'overdue' as const, label: `Terlambat (${buckets.overdue.length})` },
            { id: 'due_today' as const, label: `Jatuh Tempo Hari Ini (${buckets.due_today.length})` },
            { id: 'upcoming' as const, label: `Mendatang (${buckets.upcoming.length})` },
            { id: 'no_due_date' as const, label: `Tanpa Batas (${buckets.no_due_date.length})` },
            { id: 'logs' as const, label: `Log Notifikasi (${notifications.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold',
                tab === t.id
                  ? 'bg-[#4338CA] text-white dark:bg-indigo-500 dark:text-white'
                  : 'border border-black/[0.08] dark:border-white/[0.12] bg-white text-slate-600 dark:bg-[#2C2C2E] dark:text-[#AEAEB2]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'logs' ? (
          <div className="space-y-3">
            {unreadNotifs > 0 && (
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => void markAllNotificationsRead(ownerId)}>
                  <CheckCheck className="h-4 w-4" />
                  Tandai Semua Dibaca
                </Button>
              </div>
            )}
            {notifications.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-6 w-6" />}
                title="Belum ada log pengingat"
                description="Log pengingat harian dan aktivitas penagihan WhatsApp akan tercatat di sini."
              />
            ) : (
              notifications.map((n) => (
                <Card
                  key={n.id}
                  className={cn('space-y-1.5', n.status !== 'read' && 'border-indigo-600 dark:border-indigo-400 bg-indigo-500/10 dark:bg-indigo-400/12')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-[#F5F5F7]">{n.title}</span>
                    <Badge variant={n.status === 'read' ? 'neutral' : 'teal'}>
                      {n.notification_type === 'whatsapp_prepared' ? 'WhatsApp' : n.status === 'read' ? 'Dibaca' : 'Baru'}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-[#AEAEB2]">{n.message}</p>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400 dark:text-[#8E8E93]">
                    <span>{formatDateTimeWIB(n.created_at)}</span>
                    {n.status !== 'read' && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead(n.id)}
                        className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Tandai dibaca
                      </button>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        ) : activeList.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title="Tidak ada tagihan di kategori ini"
            description="Tagihan akan otomatis muncul sesuai tanggal jatuh temponya."
          />
        ) : (
          <div className="space-y-2.5">
            {activeList.map((r) => {
              const cust = customerMap.get(r.customer_id);
              const waUrl = buildWhatsAppReminderUrl({
                phone: cust?.phone ?? '',
                customerName: cust?.name ?? 'Pelanggan',
                outstandingAmount: r.outstanding_amount,
                depotName: profile?.business_name,
                dueDate: r.due_date,
              });
              return (
                <Card key={r.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/receivables/${r.id}`} className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                          {cust?.name ?? 'Pelanggan'}
                        </span>
                        {r.status === 'overdue' && (
                          <Badge variant="danger">
                            <AlertTriangle className="h-3 w-3" />
                            Terlambat
                          </Badge>
                        )}
                        {r.status === 'partially_paid' && <Badge variant="warning">Sebagian</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#98989D]">
                        Jatuh tempo: {r.due_date ? formatDateDDMMYYYY(r.due_date) : 'Tanpa tanggal jatuh tempo'}
                      </p>
                    </Link>
                    <p className="tabular-nums text-base font-extrabold text-rose-600 dark:text-rose-400">
                      {formatIDR(r.outstanding_amount)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        void logWhatsAppReminderPrepared(
                          ownerId,
                          r.customer_id,
                          r.id,
                          cust?.name ?? 'Pelanggan',
                          r.outstanding_amount,
                        );
                      }}
                    >
                      <Button variant="secondary" fullWidth size="sm">
                        <MessageCircle className="h-4 w-4" />
                        Tagih via WhatsApp
                      </Button>
                    </a>
                    <Link to={`/payments/collect?customerId=${r.customer_id}&receivableId=${r.id}`}>
                      <Button fullWidth size="sm">
                        Catat Bayar
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
