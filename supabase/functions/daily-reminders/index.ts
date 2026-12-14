// Supabase Edge Function: daily-reminders
// Dijalankan terjadwal oleh pg_cron setiap 15 menit untuk memeriksa jam pengingat WIB (Asia/Jakarta),
// membuat log notifikasi idempoten per (receivable_id, scheduled_date),
// dan mengirim Web Push Notification (kompatibel iOS Safari Home Screen PWA) via VAPID.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

function getWibNow() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return { dateStr, timeStr };
}

function formatRupiah(val: number): string {
  return 'Rp' + Math.round(val).toLocaleString('id-ID');
}

function formatDateId(isoDate: string | null): string {
  if (!isoDate) return 'Tanpa tanggal jatuh tempo';
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const cronSecret = Deno.env.get('CRON_SECRET');
    if (cronSecret && req.headers.get('x-cron-secret') !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@depotflow.app';

    if (vapidPublic && vapidPrivate) {
      webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { dateStr: todayWib, timeStr: nowWib } = getWibNow();

    // Update overdue status in database
    await admin
      .from('receivables')
      .update({ status: 'overdue', updated_at: new Date().toISOString() })
      .in('status', ['unpaid', 'partially_paid'])
      .lt('due_date', todayWib);

    const { data: prefsList, error: prefsErr } = await admin
      .from('notification_preferences')
      .select('*')
      .eq('reminder_enabled', true);

    if (prefsErr) throw prefsErr;

    let sentCount = 0;

    for (const pref of prefsList ?? []) {
      const targetTime = pref.reminder_time || '09:00';
      if (nowWib < targetTime) continue;

      const { data: receivables } = await admin
        .from('receivables')
        .select('id, customer_id, outstanding_amount, due_date, status, customers(name)')
        .eq('owner_id', pref.owner_id)
        .eq('reminder_enabled', true)
        .in('status', ['unpaid', 'partially_paid', 'overdue'])
        .gt('outstanding_amount', 0);

      if (!receivables || receivables.length === 0) continue;

      const { data: subscriptions } = await admin
        .from('push_subscriptions')
        .select('*')
        .eq('owner_id', pref.owner_id)
        .eq('is_active', true);

      for (const rec of receivables) {
        const custName = (rec.customers as { name?: string } | null)?.name ?? 'Pelanggan';
        const statusLabel =
          rec.status === 'overdue'
            ? 'Terlambat'
            : rec.status === 'partially_paid'
            ? 'Dibayar sebagian'
            : 'Belum lunas';

        const title = 'Pengingat Tagihan DepotFlow';
        const message = `${custName} masih memiliki tagihan ${formatRupiah(Number(rec.outstanding_amount))}.\nStatus: ${statusLabel}.\nJatuh tempo: ${formatDateId(rec.due_date)}.\nSilakan lakukan penagihan.`;

        // Idempotent insert: unique partial index prevents duplicate daily reminder
        const { data: inserted, error: insErr } = await admin
          .from('notifications')
          .insert({
            owner_id: pref.owner_id,
            customer_id: rec.customer_id,
            receivable_id: rec.id,
            notification_type: 'web_push',
            title,
            message,
            scheduled_date: todayWib,
            status: 'pending',
          })
          .select()
          .maybeSingle();

        if (insErr || !inserted) continue; // Already generated today

        let pushSucceeded = false;
        if (vapidPublic && vapidPrivate && subscriptions && subscriptions.length > 0) {
          for (const sub of subscriptions) {
            try {
              await webpush.sendNotification(
                {
                  endpoint: sub.endpoint,
                  keys: { p256dh: sub.p256dh, auth: sub.auth },
                },
                JSON.stringify({
                  title,
                  body: `${custName} - ${formatRupiah(Number(rec.outstanding_amount))} (${statusLabel})`,
                  url: `/receivables/${rec.id}`,
                }),
              );
              pushSucceeded = true;
            } catch (pushErr: unknown) {
              const statusCode = (pushErr as { statusCode?: number }).statusCode;
              if (statusCode === 404 || statusCode === 410) {
                await admin
                  .from('push_subscriptions')
                  .update({ is_active: false })
                  .eq('id', sub.id);
              }
            }
          }
        }

        await admin
          .from('notifications')
          .update({
            status: pushSucceeded ? 'sent' : 'pending',
            sent_at: pushSucceeded ? new Date().toISOString() : null,
          })
          .eq('id', inserted.id);

        sentCount++;
      }
    }

    return new Response(
      JSON.stringify({ status: 'ok', date: todayWib, processed: sentCount }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
