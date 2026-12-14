# DepotFlow — Smart Depot Management System (iPhone PWA)

**DepotFlow** adalah aplikasi Progressive Web App (PWA) *mobile-first* yang dirancang khusus untuk pemilik usaha depot air isi ulang di Indonesia (Bahasa Indonesia, Rupiah/IDR, format tanggal `DD/MM/YYYY`, zona waktu `Asia/Jakarta` / WIB).

## Arsitektur 4 Lapisan
1. **Presentation Layer** (`src/pages/`, `src/components/`, `src/layouts/`, `src/hooks/`)
2. **Business Logic Layer** (`src/domain/`, `src/services/`)
3. **Data Access Layer** (`src/data/dexieDb.ts`, `src/data/supabaseClient.ts`, `src/data/supabaseSyncAdapter.ts`)
4. **Offline Synchronization Layer** (`src/sync/syncEngine.ts`, `src/sync/SyncContext.tsx`, `src/sw.ts`)

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env
npm run dev
```

> Catatan: Apabila `.env` belum diisi kredensial Supabase, DepotFlow tetap berjalan penuh dalam **Mode Lokal (IndexedDB)** dan menyimpan seluruh transaksi ke antrean sinkronisasi lokal secara jujur hingga koneksi cloud dikonfigurasi.

## Setup Supabase (Database, RLS, RPC & Edge Functions)

1. Buat proyek baru di [Supabase](https://supabase.com).
2. Jalankan 4 migrasi SQL di folder `supabase/migrations/` secara berurutan (melalui `supabase db push` atau SQL Editor Supabase):
   - `20261214000001_initial_schema.sql`
   - `20261214000002_rls_policies.sql`
   - `20261214000003_financial_rpcs.sql`
   - `20261214000004_cron_reminders.sql`
3. Nonaktifkan *Public Signup* di **Authentication -> Providers -> Email -> Allow new users to sign up = OFF** (akun pemilik tunggal dibuat aman melalui Edge Function `setup-owner`).
4. Buat VAPID keys untuk Web Push Notification:
   ```bash
   npx web-push generate-vapid-keys
   ```
5. Set Edge Function secrets di Supabase (**JANGAN** taruh `SUPABASE_SERVICE_ROLE_KEY` di frontend `.env`):
   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:pemilik@depotanda.id CRON_SECRET=...
   supabase functions deploy setup-owner
   supabase functions deploy daily-reminders
   supabase functions deploy send-test-push
   ```
6. Jadwalkan `daily-reminders` setiap 15 menit via Supabase Cron (`pg_cron` + `pg_net` pada `supabase/migrations/20261214000004_cron_reminders.sql`).

## Instalasi PWA & Push Notification di iPhone (iOS Safari)
1. Deploy frontend ke **Vercel** (HTTPS wajib untuk PWA & Push iOS).
2. Buka URL Vercel DepotFlow di **Safari iPhone**.
3. Ketuk tombol **Bagikan (Share)** -> **Tambah ke Layar Utama (Add to Home Screen)**.
4. Buka DepotFlow dari ikon Home Screen, masuk ke **Pengingat Tagihan**, lalu ketuk **Aktifkan Push Notification** dan izinkan notifikasi iOS.

## Pengujian & Verifikasi
```bash
npx tsc -b        # TypeScript strict check
npx vitest run    # 10 Acceptance Tests + Data Integrity Tests
npm run build     # Production Vite + PWA Service Worker build
```
