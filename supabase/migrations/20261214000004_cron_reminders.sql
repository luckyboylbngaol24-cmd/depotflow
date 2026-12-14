-- DepotFlow Scheduled Daily Reminders (pg_cron + pg_net)
-- Catatan: Pastikan ekstensi pg_cron dan pg_net aktif di Supabase Dashboard -> Database -> Extensions,
-- serta ganti <PROJECT_REF> dan <CRON_SECRET> saat deploy produksi (atau jadwalkan via Supabase Cron Dashboard).

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Cek setiap 15 menit (menit 0, 15, 30, 45) agar sesuai dengan jam pengingat yang dikonfigurasi pemilik (WIB)
-- Contoh konfigurasi schedule di produksi:
-- SELECT cron.schedule(
--   'depotflow-daily-reminders',
--   '*/15 * * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/daily-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
