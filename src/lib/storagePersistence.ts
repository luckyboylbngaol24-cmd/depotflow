import { isIosDevice, isStandalonePwa } from './pushNotifications';

export interface StoragePersistenceStatus {
  isIos: boolean;
  isStandalone: boolean;
  supportsPersist: boolean;
  isPersisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export async function getStoragePersistenceStatus(): Promise<StoragePersistenceStatus> {
  const isIos = isIosDevice();
  const isStandalone = isStandalonePwa();
  const storageApi = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const supportsPersist = Boolean(storageApi && typeof storageApi.persist === 'function');

  let isPersisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  if (storageApi && typeof storageApi.persisted === 'function') {
    try {
      isPersisted = await storageApi.persisted();
    } catch {
      isPersisted = false;
    }
  }

  if (storageApi && typeof storageApi.estimate === 'function') {
    try {
      const est = await storageApi.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    } catch {
      usageBytes = null;
      quotaBytes = null;
    }
  }

  return {
    isIos,
    isStandalone,
    supportsPersist,
    isPersisted,
    usageBytes,
    quotaBytes,
  };
}

export async function requestPersistentStorage(): Promise<StoragePersistenceStatus> {
  const status = await getStoragePersistenceStatus();
  if (typeof navigator === 'undefined') return status;

  const storageApi = navigator.storage;
  if (status.supportsPersist && !status.isPersisted && storageApi?.persist) {
    try {
      const granted = await storageApi.persist();
      if (typeof storageApi.persisted === 'function') {
        try {
          status.isPersisted = (await storageApi.persisted()) || granted;
        } catch {
          status.isPersisted = granted;
        }
      } else {
        status.isPersisted = granted;
      }
    } catch {
      // Ignore if browser rejects persistence request
    }
  }

  return status;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}
