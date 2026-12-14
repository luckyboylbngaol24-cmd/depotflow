import { db } from '../data/dexieDb';
import type { InventoryItem, InventoryMovementType } from '../domain/types';
import { inventoryAdjustmentSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { syncEngine } from '../sync/syncEngine';

export async function adjustInventory(
  ownerId: string,
  rawInput: {
    inventory_id: string;
    movement_type: 'add' | 'reduce' | 'damage' | 'loss' | 'correction';
    quantity: number;
    notes: string;
    allow_negative?: boolean;
  },
): Promise<InventoryItem> {
  const parsed = inventoryAdjustmentSchema.parse(rawInput);
  const now = new Date().toISOString();
  const isPositive = parsed.movement_type === 'add';
  const delta = isPositive ? parsed.quantity : -parsed.quantity;
  let updatedItem!: InventoryItem;

  await db.transaction(
    'rw',
    [db.inventory, db.inventory_movements, db.audit_logs, db.sync_queue],
    async () => {
      const inv = await db.inventory.get(parsed.inventory_id);
      if (!inv || inv.owner_id !== ownerId) {
        throw new Error('Data inventaris galon tidak ditemukan.');
      }
      const nextQty = inv.current_quantity + delta;
      if (!parsed.allow_negative && nextQty < 0) {
        throw new Error(`Stok akhir tidak boleh negatif (stok saat ini ${inv.current_quantity}).`);
      }

      updatedItem = {
        ...inv,
        current_quantity: Math.max(0, nextQty),
        updated_at: now,
      };
      await db.inventory.put(updatedItem);

      await db.inventory_movements.put({
        id: generateUUID(),
        owner_id: ownerId,
        inventory_id: inv.id,
        movement_type: parsed.movement_type as InventoryMovementType,
        quantity: delta,
        reference_type: 'adjustment',
        reference_id: null,
        notes: parsed.notes,
        created_at: now,
      });

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'inventory',
        entity_id: inv.id,
        action: parsed.movement_type,
        old_data: { current_quantity: inv.current_quantity },
        new_data: { current_quantity: updatedItem.current_quantity, notes: parsed.notes },
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: generateUUID(),
        operation_type: 'adjust_inventory',
        entity_type: 'inventory',
        entity_id: inv.id,
        payload: {
          inventory_id: inv.id,
          movement_type: parsed.movement_type,
          delta,
          notes: parsed.notes,
        },
        status: 'pending',
        retry_count: 0,
        last_error: null,
        created_at: now,
        updated_at: now,
      });
    },
  );

  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updatedItem;
}

/** Koreksi langsung jumlah stok dengan selisih (untuk mode Koreksi Stok absolut) */
export async function setInventoryExactCount(
  ownerId: string,
  inventoryId: string,
  targetQuantity: number,
  notes: string,
): Promise<InventoryItem> {
  if (targetQuantity < 0) throw new Error('Jumlah stok tidak boleh negatif.');
  if (notes.trim().length < 3) throw new Error('Catatan alasan koreksi wajib diisi.');
  const inv = await db.inventory.get(inventoryId);
  if (!inv || inv.owner_id !== ownerId) throw new Error('Stok tidak ditemukan.');

  const delta = Math.round(targetQuantity) - inv.current_quantity;
  if (delta === 0) return inv;

  const now = new Date().toISOString();
  const updated: InventoryItem = {
    ...inv,
    current_quantity: Math.round(targetQuantity),
    updated_at: now,
  };

  await db.transaction('rw', [db.inventory, db.inventory_movements, db.sync_queue], async () => {
    await db.inventory.put(updated);
    await db.inventory_movements.put({
      id: generateUUID(),
      owner_id: ownerId,
      inventory_id: inv.id,
      movement_type: 'correction',
      quantity: delta,
      reference_type: 'adjustment',
      reference_id: null,
      notes: notes.trim(),
      created_at: now,
    });
    await db.sync_queue.put({
      id: generateUUID(),
      owner_id: ownerId,
      idempotency_key: generateUUID(),
      operation_type: 'adjust_inventory',
      entity_type: 'inventory',
      entity_id: inv.id,
      payload: {
        inventory_id: inv.id,
        movement_type: 'correction',
        delta,
        notes: notes.trim(),
      },
      status: 'pending',
      retry_count: 0,
      last_error: null,
      created_at: now,
      updated_at: now,
    });
  });

  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}
