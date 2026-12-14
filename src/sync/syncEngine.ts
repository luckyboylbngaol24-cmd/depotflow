import { db } from '../data/dexieDb';
import { supabaseSyncTransport, type SyncTransport } from '../data/supabaseSyncAdapter';
import type { SyncOperationType, SyncQueueItem } from '../domain/types';
import { generateUUID, getOrCreateDeviceId } from '../lib/crypto';

export type SyncListener = (state: SyncSnapshot) => void;

export interface SyncSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  cloudConfigured: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

class SyncEngine {
  private listeners = new Set<SyncListener>();
  private isSyncing = false;
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;
  private customTransport: SyncTransport | null = null;
  private onlineOverride: boolean | null = null;

  setTransport(transport: SyncTransport | null): void {
    this.customTransport = transport;
  }

  setOnlineOverride(online: boolean | null): void {
    this.onlineOverride = online;
    void this.notifyListeners();
  }

  getIsOnline(): boolean {
    if (this.onlineOverride !== null) return this.onlineOverride;
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine;
  }

  private getTransport(): SyncTransport {
    return this.customTransport ?? supabaseSyncTransport;
  }

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    void this.getSnapshot().then(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async getSnapshot(): Promise<SyncSnapshot> {
    const [pendingCount, failedCount] = await Promise.all([
      db.sync_queue.where('status').anyOf(['pending', 'syncing']).count(),
      db.sync_queue.where('status').anyOf(['failed', 'conflict']).count(),
    ]);
    return {
      isOnline: this.getIsOnline(),
      isSyncing: this.isSyncing,
      cloudConfigured: this.getTransport().isReady(),
      pendingCount,
      failedCount,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
    };
  }

  async notifyListeners(): Promise<void> {
    const snap = await this.getSnapshot();
    for (const l of this.listeners) l(snap);
  }

  /**
   * Menambahkan item ke antrean sinkronisasi lokal.
   * Status awal selalu 'pending' — tidak pernah ditandai 'synced' sebelum konfirmasi server!
   */
  async enqueue(params: {
    ownerId: string;
    operationType: SyncOperationType;
    entityType: string;
    entityId: string;
    payload: Record<string, unknown>;
    idempotencyKey?: string;
  }): Promise<SyncQueueItem> {
    const now = new Date().toISOString();
    const item: SyncQueueItem = {
      id: generateUUID(),
      owner_id: params.ownerId,
      idempotency_key: params.idempotencyKey ?? generateUUID(),
      operation_type: params.operationType,
      entity_type: params.entityType,
      entity_id: params.entityId,
      payload: params.payload,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      created_at: now,
      updated_at: now,
    };
    await db.sync_queue.put(item);
    return item;
  }

  /** Memicu Background Sync API di Service Worker jika tersedia */
  async requestBackgroundSync(): Promise<void> {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const syncReg = reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } };
        if (syncReg.sync) {
          await syncReg.sync.register('depotflow-sync');
        }
      } catch {
        // Background Sync tidak didukung di semua browser (mis. Safari), aman diabaikan
      }
    }
  }

  /**
   * Mengirim antrean pending secara berurutan (FIFO) ke server cloud.
   */
  async flushQueue(): Promise<{ synced: number; failed: number }> {
    const transport = this.getTransport();
    if (this.isSyncing) return { synced: 0, failed: 0 };
    if (!this.getIsOnline()) {
      await this.notifyListeners();
      return { synced: 0, failed: 0 };
    }
    if (!transport.isReady()) {
      await this.notifyListeners();
      return { synced: 0, failed: 0 };
    }

    this.isSyncing = true;
    this.lastError = null;
    await this.notifyListeners();

    let synced = 0;
    let failed = 0;
    const deviceId = getOrCreateDeviceId();

    try {
      const pendingItems = await db.sync_queue.where('status').equals('pending').sortBy('created_at');

      for (const item of pendingItems) {
        if (!this.getIsOnline()) break;

        await db.sync_queue.update(item.id, {
          status: 'syncing',
          updated_at: new Date().toISOString(),
        });

        const res = await transport.dispatch(item);
        const now = new Date().toISOString();

        if (res.ok) {
          await db.sync_queue.update(item.id, {
            status: 'synced',
            last_error: null,
            updated_at: now,
          });
          await db.sync_logs.put({
            id: generateUUID(),
            owner_id: item.owner_id,
            device_id: deviceId,
            operation_type: item.operation_type,
            entity_type: item.entity_type,
            entity_id: item.entity_id,
            idempotency_key: item.idempotency_key,
            sync_status: 'synced',
            error_message: null,
            created_at: now,
          });
          synced++;
        } else {
          const nextStatus = res.conflict ? 'conflict' : 'failed';
          await db.sync_queue.update(item.id, {
            status: nextStatus,
            retry_count: item.retry_count + 1,
            last_error: res.error || 'Gagal mengirim ke server',
            updated_at: now,
          });
          await db.sync_logs.put({
            id: generateUUID(),
            owner_id: item.owner_id,
            device_id: deviceId,
            operation_type: item.operation_type,
            entity_type: item.entity_type,
            entity_id: item.entity_id,
            idempotency_key: item.idempotency_key,
            sync_status: res.conflict ? 'conflict' : 'failed',
            error_message: res.error || 'Sync gagal',
            created_at: now,
          });
          this.lastError = res.error || 'Sebagian transaksi gagal sinkron';
          failed++;
        }
      }

      if (synced > 0 && failed === 0) {
        this.lastSyncedAt = new Date().toISOString();
      }
    } finally {
      this.isSyncing = false;
      await this.notifyListeners();
    }

    return { synced, failed };
  }

  async retryFailedItem(itemId: string): Promise<void> {
    await db.sync_queue.update(itemId, {
      status: 'pending',
      last_error: null,
      updated_at: new Date().toISOString(),
    });
    await this.notifyListeners();
    await this.flushQueue();
  }

  async retryAllFailed(): Promise<{ synced: number; failed: number }> {
    const failedItems = await db.sync_queue.where('status').anyOf(['failed', 'conflict']).toArray();
    const now = new Date().toISOString();
    for (const item of failedItems) {
      await db.sync_queue.update(item.id, { status: 'pending', updated_at: now });
    }
    return this.flushQueue();
  }

  async discardQueueItem(itemId: string): Promise<void> {
    await db.sync_queue.delete(itemId);
    await this.notifyListeners();
  }

  async pullFromServer(ownerId: string): Promise<{ ok: boolean; error?: string }> {
    const transport = this.getTransport();
    if (!this.getIsOnline() || !transport.isReady()) {
      return { ok: false, error: 'Tidak terhubung ke server cloud' };
    }
    try {
      await transport.pullAll(ownerId);
      this.lastSyncedAt = new Date().toISOString();
      await this.notifyListeners();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Gagal menarik data server' };
    }
  }
}

export const syncEngine = new SyncEngine();
