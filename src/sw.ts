/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const BASE_URL = import.meta.env.BASE_URL || '/';
const precacheEntries = self.__WB_MANIFEST || [];

self.skipWaiting();
clientsClaim();

precacheAndRoute(precacheEntries);

// SPA offline fallback
try {
  const indexUrls = precacheEntries
    .map((entry) => (typeof entry === 'string' ? entry : entry.url))
    .filter((u) => u.endsWith('index.html'));
  const handler = createHandlerBoundToURL(indexUrls[0] || `${BASE_URL}index.html`);
  registerRoute(
    new NavigationRoute(handler, {
      denylist: [/^\/api\//],
    }),
  );
} catch {
  // Dev mode without precached index.html
}

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'depotflow-fonts',
    plugins: [new ExpirationPlugin({ maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  }),
);

// Supabase REST read requests fallback gracefully when offline
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.hostname.endsWith('.supabase.co'),
  new NetworkFirst({
    cacheName: 'depotflow-api-cache',
    networkTimeoutSeconds: 4,
    plugins: [new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 })],
  }),
);

// Web Push Notification handler (kompatibel iOS 16.4+ Home Screen PWA)
self.addEventListener('push', (event) => {
  let payload: { title?: string; body?: string; url?: string } = {
    title: 'Pengingat Tagihan DepotFlow',
    body: 'Ada tagihan pelanggan yang perlu ditindaklanjuti.',
    url: '/reminders',
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'DepotFlow', {
      body: payload.body,
      icon: `${BASE_URL}icons/icon-192.png`,
      badge: `${BASE_URL}icons/icon-192.png`,
      tag: 'depotflow-reminder',
      data: { url: payload.url || '/reminders' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url || '/reminders';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'NAVIGATE', url: targetUrl });
          return;
        }
      }
      const openUrl = `${BASE_URL}${targetUrl.replace(/^\//, '')}`;
      return self.clients.openWindow(openUrl);
    }),
  );
});

// Background Sync listener to wake active client queue
self.addEventListener('sync', (event: Event) => {
  const syncEvent = event as Event & { tag?: string; waitUntil?: (p: Promise<unknown>) => void };
  if (syncEvent.tag === 'depotflow-sync' && syncEvent.waitUntil) {
    syncEvent.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'TRIGGER_SYNC' });
        }
      }),
    );
  }
});
