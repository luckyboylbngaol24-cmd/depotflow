import { db } from '../data/dexieDb';
import type { DeliveryOrder, DeliveryStatus } from '../domain/types';
import { deliveryOrderSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export async function createDeliveryOrder(
  ownerId: string,
  rawInput: {
    customer_id?: string | null;
    customer_name: string;
    phone?: string;
    address: string;
    quantity: number;
    delivery_date: string;
    delivery_fee?: number;
    notes?: string;
  },
): Promise<DeliveryOrder> {
  const parsed = deliveryOrderSchema.parse({
    ...rawInput,
    delivery_fee: toRupiahInt(rawInput.delivery_fee ?? 0),
  });
  const now = new Date().toISOString();
  const order: DeliveryOrder = {
    id: generateUUID(),
    owner_id: ownerId,
    customer_id: parsed.customer_id ?? null,
    customer_name: parsed.customer_name,
    phone: parsed.phone ?? '',
    address: parsed.address,
    quantity: parsed.quantity,
    delivery_date: parsed.delivery_date,
    delivery_fee: parsed.delivery_fee,
    status: 'pending',
    notes: parsed.notes ?? '',
    sale_id: null,
    created_at: now,
    updated_at: now,
  };

  await db.delivery_orders.put(order);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_delivery',
    entityType: 'delivery_order',
    entityId: order.id,
    payload: order as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return order;
}

export async function updateDeliveryStatus(
  ownerId: string,
  orderId: string,
  status: DeliveryStatus,
  saleId?: string | null,
): Promise<DeliveryOrder> {
  const existing = await db.delivery_orders.get(orderId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Pesanan pengantaran tidak ditemukan.');
  }
  const updated: DeliveryOrder = {
    ...existing,
    status,
    sale_id: saleId !== undefined ? saleId : existing.sale_id,
    updated_at: new Date().toISOString(),
  };

  await db.delivery_orders.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_delivery',
    entityType: 'delivery_order',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}

export async function updateDeliveryOrder(
  ownerId: string,
  orderId: string,
  updates: {
    customer_name: string;
    phone: string;
    address: string;
    quantity: number;
    delivery_date: string;
    delivery_fee: number;
    notes: string;
  },
): Promise<DeliveryOrder> {
  const existing = await db.delivery_orders.get(orderId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Pesanan pengantaran tidak ditemukan.');
  }
  const parsed = deliveryOrderSchema.parse({
    ...updates,
    customer_id: existing.customer_id,
    delivery_fee: toRupiahInt(updates.delivery_fee),
  });
  const updated: DeliveryOrder = {
    ...existing,
    customer_name: parsed.customer_name,
    phone: parsed.phone,
    address: parsed.address,
    quantity: parsed.quantity,
    delivery_date: parsed.delivery_date,
    delivery_fee: parsed.delivery_fee,
    notes: parsed.notes,
    updated_at: new Date().toISOString(),
  };
  await db.delivery_orders.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_delivery',
    entityType: 'delivery_order',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}
