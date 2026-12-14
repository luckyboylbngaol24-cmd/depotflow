import { db } from '../data/dexieDb';
import type { Product } from '../domain/types';
import { generateUUID } from '../lib/crypto';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export async function upsertProduct(
  ownerId: string,
  input: {
    id?: string;
    name: string;
    price: number;
    unit?: string;
    is_active?: boolean;
  },
): Promise<Product> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error('Nama produk minimal 2 karakter.');
  const price = toRupiahInt(input.price);
  if (price < 0) throw new Error('Harga produk tidak boleh negatif.');

  const now = new Date().toISOString();
  const existing = input.id ? await db.products.get(input.id) : undefined;
  const product: Product = {
    id: existing?.id ?? generateUUID(),
    owner_id: ownerId,
    name,
    price,
    unit: input.unit?.trim() || 'galon',
    is_active: input.is_active ?? existing?.is_active ?? true,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  };

  await db.products.put(product);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_product',
    entityType: 'product',
    entityId: product.id,
    payload: product as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return product;
}
