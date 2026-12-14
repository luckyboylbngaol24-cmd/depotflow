import { isSupabaseConfigured, supabase } from '../data/supabaseClient';
import { db } from '../data/dexieDb';
import { generateUUID } from './crypto';

export interface PushCapabilityReport {
  supported: boolean;
  isIos: boolean;
  isStandalonePwa: boolean;
  permission: NotificationPermission | 'unsupported';
  vapidConfigured: boolean;
  hasSubscription: boolean;
  reason?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const navStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  return navStandalone || mediaStandalone;
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const base = import.meta.env.BASE_URL || '/';
    const registration = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base });
    return registration;
  } catch {
    return null;
  }
}

export async function getPushCapabilityReport(): Promise<PushCapabilityReport> {
  const isIos = isIosDevice();
  const standalone = isStandalonePwa();
  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  const vapidConfigured = Boolean(vapidPublicKey && !vapidPublicKey.includes('your-vapid'));

  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      isIos,
      isStandalonePwa: standalone,
      permission: 'unsupported',
      vapidConfigured,
      hasSubscription: false,
      reason: isIos && !standalone
        ? 'Di iPhone/iPad, Push Notification hanya aktif setelah aplikasi ditambahkan ke Home Screen (Bagikan -> Tambah ke Layar Utama).'
        : 'Browser ini belum mendukung Web Push Notification.',
    };
  }

  if (isIos && !standalone) {
    return {
      supported: false,
      isIos: true,
      isStandalonePwa: false,
      permission: Notification.permission,
      vapidConfigured,
      hasSubscription: false,
      reason: 'Untuk menerima Push Notification di iPhone Safari, pasang DepotFlow ke Home Screen terlebih dahulu via HTTPS.',
    };
  }

  let hasSubscription = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (reg && 'pushManager' in reg) {
      const sub = await reg.pushManager.getSubscription();
      hasSubscription = Boolean(sub);
    }
  } catch {
    hasSubscription = false;
  }

  return {
    supported: true,
    isIos,
    isStandalonePwa: standalone,
    permission: Notification.permission,
    vapidConfigured,
    hasSubscription,
  };
}

export async function subscribeToWebPush(ownerId: string): Promise<{ ok: boolean; message: string }> {
  const report = await getPushCapabilityReport();
  if (!report.supported) {
    return { ok: false, message: report.reason || 'Push Notification belum didukung di perangkat ini.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'Izin notifikasi ditolak. Aktifkan izin notifikasi di Pengaturan Safari/Perangkat.' };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapidPublicKey || vapidPublicKey.includes('your-vapid')) {
    return {
      ok: false,
      message: 'Izin notifikasi browser aktif, tetapi VITE_VAPID_PUBLIC_KEY belum dikonfigurasi untuk Push server.',
    };
  }

  const reg = (await navigator.serviceWorker.getRegistration('/')) || (await registerAppServiceWorker());
  if (!reg || !('pushManager' in reg)) {
    return { ok: false, message: 'Service Worker belum siap menerima Push.' };
  }

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });

  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  const now = new Date().toISOString();

  await db.push_subscriptions.put({
    id: generateUUID(),
    owner_id: ownerId,
    endpoint: sub.endpoint,
    p256dh,
    auth,
    user_agent: navigator.userAgent,
    is_active: true,
    created_at: now,
    updated_at: now,
  });

  if (isSupabaseConfigured && supabase) {
    await supabase.from('push_subscriptions').upsert(
      {
        owner_id: ownerId,
        endpoint: sub.endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent,
        is_active: true,
        updated_at: now,
      },
      { onConflict: 'endpoint' },
    );
  }

  return { ok: true, message: 'Web Push Notification berhasil diaktifkan untuk perangkat ini.' };
}

export async function triggerServerTestPush(): Promise<{ ok: boolean; message: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: 'Push server memerlukan koneksi Supabase & Edge Function daily-reminders/send-test-push.',
    };
  }
  const { data, error } = await supabase.functions.invoke('send-test-push');
  if (error) {
    return { ok: false, message: error.message || 'Gagal memanggil fungsi uji push.' };
  }
  const delivered = (data as { delivered?: number } | null)?.delivered ?? 0;
  return { ok: delivered > 0, message: delivered > 0 ? 'Push uji coba dikirim ke perangkat Anda!' : 'Tidak ada langganan push aktif.' };
}
