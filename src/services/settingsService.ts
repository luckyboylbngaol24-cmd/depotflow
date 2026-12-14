import { db } from '../data/dexieDb';
import type { AppSettings, NotificationPreference, Profile } from '../domain/types';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export async function updateBusinessProfile(
  ownerId: string,
  updates: { business_name: string; owner_name: string; phone: string; address: string },
): Promise<Profile> {
  const existing = await db.profiles.where('owner_id').equals(ownerId).first();
  if (!existing) throw new Error('Profil depot tidak ditemukan.');
  if (!updates.business_name.trim() || !updates.owner_name.trim()) {
    throw new Error('Nama depot dan nama pemilik wajib diisi.');
  }

  const updated: Profile = {
    ...existing,
    business_name: updates.business_name.trim(),
    owner_name: updates.owner_name.trim(),
    phone: updates.phone.trim(),
    address: updates.address.trim(),
    updated_at: new Date().toISOString(),
  };

  await db.profiles.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_profile',
    entityType: 'profile',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}

export async function updateAppSettings(
  ownerId: string,
  updates: Partial<
    Pick<
      AppSettings,
      | 'default_price'
      | 'cogs_per_gallon'
      | 'reminder_enabled'
      | 'reminder_time'
      | 'default_reminder_frequency'
      | 'reminder_scope'
      | 'min_filled_stock'
      | 'min_empty_stock'
      | 'auto_deduct_filled'
      | 'auto_add_empty_on_return'
    >
  >,
): Promise<AppSettings> {
  const existing = await db.app_settings.where('owner_id').equals(ownerId).first();
  if (!existing) throw new Error('Pengaturan aplikasi tidak ditemukan.');

  const now = new Date().toISOString();
  const updated: AppSettings = {
    ...existing,
    ...updates,
    default_price:
      updates.default_price !== undefined ? Math.max(0, toRupiahInt(updates.default_price)) : existing.default_price,
    cogs_per_gallon:
      updates.cogs_per_gallon !== undefined
        ? Math.max(0, toRupiahInt(updates.cogs_per_gallon))
        : existing.cogs_per_gallon,
    updated_at: now,
  };

  await db.app_settings.put(updated);

  // Sinkronkan juga ke default product "Air Isi Ulang" jika default_price berubah
  if (updates.default_price !== undefined) {
    const primaryProduct = await db.products
      .where('owner_id')
      .equals(ownerId)
      .filter((p) => p.name.toLowerCase().includes('air isi ulang'))
      .first();
    if (primaryProduct) {
      const updatedProd = { ...primaryProduct, price: updated.default_price, updated_at: now };
      await db.products.put(updatedProd);
      await syncEngine.enqueue({
        ownerId,
        operationType: 'upsert_product',
        entityType: 'product',
        entityId: updatedProd.id,
        payload: updatedProd as unknown as Record<string, unknown>,
      });
    }
  }

  // Sinkronkan preferensi notifikasi
  const notifPref = await db.notification_preferences.where('owner_id').equals(ownerId).first();
  if (notifPref) {
    const updatedPref: NotificationPreference = {
      ...notifPref,
      reminder_enabled: updated.reminder_enabled,
      reminder_time: updated.reminder_time,
      updated_at: now,
    };
    await db.notification_preferences.put(updatedPref);
    await syncEngine.enqueue({
      ownerId,
      operationType: 'upsert_notification_pref',
      entityType: 'notification_preference',
      entityId: updatedPref.id,
      payload: updatedPref as unknown as Record<string, unknown>,
    });
  }

  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_settings',
    entityType: 'app_settings',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}
