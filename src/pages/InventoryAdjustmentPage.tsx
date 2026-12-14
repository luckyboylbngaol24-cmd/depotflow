import { SlidersHorizontal } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useInventory } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { AppShell } from '../layouts/AppShell';
import { adjustInventory, setInventoryExactCount } from '../services/inventoryService';

export const InventoryAdjustmentPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';
  const inventory = useInventory(ownerId) ?? [];

  const [inventoryId, setInventoryId] = useState('');
  const [movementType, setMovementType] = useState<'add' | 'reduce' | 'damage' | 'loss' | 'correction'>('add');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (inventory.length > 0 && !inventoryId) {
      setInventoryId(inventory[0].id);
    }
  }, [inventory, inventoryId]);

  const currentInv = inventory.find((i) => i.id === inventoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (movementType === 'correction') {
        await setInventoryExactCount(ownerId, inventoryId, quantity, notes);
      } else {
        await adjustInventory(ownerId, {
          inventory_id: inventoryId,
          movement_type: movementType,
          quantity,
          notes,
        });
      }
      showToast('Penyesuaian stok galon berhasil disimpan!');
      navigate('/inventory', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyesuaikan stok.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Penyesuaian Stok Galon" subtitle="Catat penambahan, kerusakan, atau koreksi" showBack backTo="/inventory">
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select
            label="Kategori Stok Galon"
            required
            value={inventoryId}
            onChange={(e) => setInventoryId(e.target.value)}
          >
            {inventory.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.item_type === 'filled_gallon' ? 'Galon Isi' : 'Galon Kosong'} (Saat ini:{' '}
                {inv.current_quantity})
              </option>
            ))}
          </Select>

          <Select
            label="Jenis Penyesuaian"
            value={movementType}
            onChange={(e) =>
              setMovementType(e.target.value as 'add' | 'reduce' | 'damage' | 'loss' | 'correction')
            }
          >
            <option value="add">Penambahan Stok (+)</option>
            <option value="reduce">Pengurangan Stok (-)</option>
            <option value="damage">Kerusakan Galon (-)</option>
            <option value="loss">Kehilangan Galon (-)</option>
            <option value="correction">Koreksi Stok (Set Jumlah Fisik Akhir)</option>
          </Select>

          <Input
            label={movementType === 'correction' ? 'Jumlah Stok Fisik Sebenarnya' : 'Jumlah Galon'}
            type="number"
            min={movementType === 'correction' ? 0 : 1}
            required
            value={quantity}
            onChange={(e) => setQuantity(Math.max(0, Number(e.target.value) || 0))}
            hint={
              currentInv
                ? `Stok saat ini: ${currentInv.current_quantity} galon`
                : undefined
            }
          />

          <Textarea
            label="Alasan Penyesuaian"
            required
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Mis. Pengisian ulang stok pagi / 1 galon pecah saat muat"
          />

          <Button type="submit" fullWidth size="lg" loading={saving}>
            <SlidersHorizontal className="h-4 w-4" />
            Simpan Penyesuaian Stok
          </Button>
        </form>
      </Card>
    </AppShell>
  );
};
