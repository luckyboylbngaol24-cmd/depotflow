import { db } from '../data/dexieDb';
import { buildReminderNotificationText, computeReceivableStatus } from '../domain/reminders';
import type { AppNotification } from '../domain/types';
import { generateUUID } from '../lib/crypto';
import { toWibDateKey, toWibTimeString } from '../lib/date';
import { toRupiahInt } from '../lib/format';

/**
 * Memperbarui status overdue secara otomatis berdasarkan tanggal WIB saat ini.
 */
export async function refreshOverdueReceivables(
  ownerId: string,
  todayWibKey: string = toWibDateKey(),
): Promise<void> {
  const active = await db.receivables
    .where('owner_id')
    .equals(ownerId)
    .filter((r) => r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue')
    .toArray();

  const now = new Date().toISOString();
  for (const rec of active) {
    const computed = computeReceivableStatus(
      toRupiahInt(rec.outstanding_amount),
      toRupiahInt(rec.paid_amount),
      rec.due_date,
      todayWibKey,
    );
    if (computed !== rec.status) {
      await db.receivables.update(rec.id, { status: computed, updated_at: now });
    }
  }
}

/**
 * Membuat pengingat tagihan harian secara idempoten per (receivable_id, scheduled_date).
 * - Berjalan setiap hari sampai tagihan lunas.
 * - Berhenti otomatis saat outstanding === 0 atau status 'paid'/'void'.
 * - Pembayaran sebagian TIDAK menghentikan pengingat.
 * - Tagihan tanpa due_date tetap diingatkan.
 */
export async function generateDailyReminders(
  ownerId: string,
  options?: {
    dateKey?: string;
    currentTimeWib?: string;
    forceRun?: boolean;
  },
): Promise<AppNotification[]> {
  const todayWibKey = options?.dateKey ?? toWibDateKey();
  const currentTimeWib = options?.currentTimeWib ?? toWibTimeString();

  const settings = await db.app_settings.where('owner_id').equals(ownerId).first();
  if (!settings || !settings.reminder_enabled) {
    return [];
  }

  const configuredTime = settings.reminder_time || '09:00';
  if (!options?.forceRun && currentTimeWib < configuredTime) {
    return [];
  }

  await refreshOverdueReceivables(ownerId, todayWibKey);

  const [receivables, customers, existingToday] = await Promise.all([
    db.receivables
      .where('owner_id')
      .equals(ownerId)
      .filter(
        (r) =>
          (r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue') &&
          toRupiahInt(r.outstanding_amount) > 0 &&
          (settings.reminder_scope === 'all' ? true : r.reminder_enabled),
      )
      .toArray(),
    db.customers.where('owner_id').equals(ownerId).toArray(),
    db.notifications
      .where('owner_id')
      .equals(ownerId)
      .filter((n) => n.scheduled_date === todayWibKey && n.notification_type === 'in_app')
      .toArray(),
  ]);

  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const alreadySentIds = new Set(existingToday.map((n) => n.receivable_id).filter(Boolean));

  const created: AppNotification[] = [];
  const now = new Date().toISOString();

  for (const rec of receivables) {
    if (!rec.reminder_enabled) continue;
    if (alreadySentIds.has(rec.id)) continue; // Idempoten: cegah duplikat di tanggal yang sama

    if (settings.default_reminder_frequency === 'due_only' && rec.due_date && rec.due_date > todayWibKey) {
      continue;
    }

    const customer = customerMap.get(rec.customer_id);
    const { title, message } = buildReminderNotificationText({
      customerName: customer?.name ?? 'Pelanggan',
      outstandingAmount: toRupiahInt(rec.outstanding_amount),
      status: rec.status,
      dueDate: rec.due_date,
    });

    const notif: AppNotification = {
      id: generateUUID(),
      owner_id: ownerId,
      customer_id: rec.customer_id,
      receivable_id: rec.id,
      notification_type: 'in_app',
      title,
      message,
      scheduled_date: todayWibKey,
      sent_at: now,
      status: 'sent',
      read_at: null,
      created_at: now,
    };

    await db.notifications.put(notif);
    created.push(notif);
  }

  return created;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await db.notifications.update(notificationId, {
    status: 'read',
    read_at: new Date().toISOString(),
  });
}

export async function markAllNotificationsRead(ownerId: string): Promise<void> {
  const unread = await db.notifications
    .where('owner_id')
    .equals(ownerId)
    .filter((n) => n.status !== 'read')
    .toArray();
  const now = new Date().toISOString();
  for (const item of unread) {
    await db.notifications.update(item.id, { status: 'read', read_at: now });
  }
}

export async function logWhatsAppReminderPrepared(
  ownerId: string,
  customerId: string,
  receivableId: string,
  customerName: string,
  amount: number,
): Promise<void> {
  const now = new Date().toISOString();
  await db.notifications.put({
    id: generateUUID(),
    owner_id: ownerId,
    customer_id: customerId,
    receivable_id: receivableId,
    notification_type: 'whatsapp_prepared',
    title: 'Tagih via WhatsApp',
    message: `Membuka WhatsApp tagihan untuk ${customerName} sebesar Rp${toRupiahInt(amount).toLocaleString('id-ID')}.`,
    scheduled_date: toWibDateKey(),
    sent_at: now,
    status: 'sent',
    read_at: now,
    created_at: now,
  });
}
