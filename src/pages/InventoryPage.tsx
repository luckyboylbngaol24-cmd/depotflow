import { AlertTriangle, Package, SlidersHorizontal } from 'lucide-react';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings, useInventory, useInventoryMovements } from '../hooks/useDepotData';
import { formatDateTimeWIB } from '../lib/date';
import { AppShell } from '../layouts/AppShell';

const MOVEMENT_LABEL: Record<string, string> = {
  sale: 'Penjualan',
  return_empty: 'Galon Kosong Kembali',
  add: 'Penambahan Stok',
  reduce: 'Pengurangan Stok',
  damage: 'Kerusakan Galon',
  loss: 'Kehilangan Galon',
  correction: 'Koreksi Stok',
  void_reversal: 'Pembalikan Void',
};

export const InventoryPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;
  const settings = useAppSettings(ownerId);
  const inventory = useInventory(ownerId) ?? [];
  const movements = useInventoryMovements(ownerId) ?? [];

  const summaryRows = useMemo(() => {
    return inventory.map((inv) => {
      const movs = movements.filter((m) => m.inventory_id === inv.id);
      const stockIn = movs.filter((m) => m.quantity > 0).reduce((s, m) => s + m.quantity, 0);
      const stockOut = movs.filter((m) => m.quantity < 0).reduce((s, m) => s + Math.abs(m.quantity), 0);
      const isFilled = inv.item_type === 'filled_gallon';
      const minThreshold = isFilled
        ? settings?.min_filled_stock ?? 10
        : settings?.min_empty_stock ?? 5;
      return {
        inv,
        label: isFilled ? 'Galon Isi' : 'Galon Kosong',
        stockIn,
        stockOut,
        lowStock: inv.current_quantity <= minThreshold,
        minThreshold,
      };
    });
  }, [inventory, movements, settings]);

  const invLabelMap = useMemo(
    () =>
      new Map(
        inventory.map((i) => [i.id, i.item_type === 'filled_gallon' ? 'Galon Isi' : 'Galon Kosong']),
      ),
    [inventory],
  );

  return (
    <AppShell
      title="Stok Galon"
      subtitle="Pelacakan sederhana Galon Isi & Galon Kosong"
      showBack
      backTo="/more"
      rightSlot={
        <Link to="/inventory/adjust">
          <Button size="sm">
            <SlidersHorizontal className="h-4 w-4" />
            Sesuaikan
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {summaryRows.map((row) => (
            <Card key={row.inv.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDF2ED] text-[#176B61]">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#202B29]">{row.label}</h2>
                    <p className="text-[11px] text-[#5B6B68]">Batas min: {row.minThreshold} galon</p>
                  </div>
                </div>
                {row.lowStock ? (
                  <Badge variant="warning">
                    <AlertTriangle className="h-3 w-3" />
                    Stok Menipis
                  </Badge>
                ) : (
                  <Badge variant="success">Aman</Badge>
                )}
              </div>

              <div className="flex items-baseline justify-between rounded-xl bg-[#F4F8F7] px-3.5 py-2.5">
                <span className="text-xs font-medium text-[#5B6B68]">Stok Saat Ini</span>
                <span className="tabular-nums text-2xl font-extrabold text-[#176B61]">
                  {row.inv.current_quantity} <span className="text-xs font-semibold">galon</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#F9FBFB] p-2">
                  <p className="text-[11px] text-[#5B6B68]">Awal</p>
                  <p className="tabular-nums font-bold">{row.inv.initial_quantity}</p>
                </div>
                <div className="rounded-lg bg-emerald-50/60 p-2">
                  <p className="text-[11px] text-[#168A5B]">Masuk</p>
                  <p className="tabular-nums font-bold text-[#168A5B]">+{row.stockIn}</p>
                </div>
                <div className="rounded-lg bg-red-50/60 p-2">
                  <p className="text-[11px] text-[#C83A3A]">Keluar</p>
                  <p className="tabular-nums font-bold text-[#C83A3A]">-{row.stockOut}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <Link to="/inventory/adjust" className="block">
          <Button variant="secondary" fullWidth>
            <SlidersHorizontal className="h-4 w-4" />
            Penyesuaian / Koreksi Stok Galon
          </Button>
        </Link>

        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-[#202B29]">Riwayat Pergerakan Stok ({movements.length})</h2>
          {movements.length === 0 ? (
            <EmptyState
              icon={<Package className="h-6 w-6" />}
              title="Belum ada pergerakan stok"
              description="Penjualan galon, pengembalian galon kosong, dan penyesuaian manual akan tercatat di sini."
            />
          ) : (
            <Card className="divide-y divide-[#EEF2F1] p-0">
              {movements.slice(0, 30).map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#202B29]">
                      {invLabelMap.get(m.inventory_id) ?? 'Galon'} ·{' '}
                      {MOVEMENT_LABEL[m.movement_type] ?? m.movement_type}
                    </p>
                    <p className="truncate text-xs text-[#5B6B68]">{m.notes || '-'}</p>
                    <p className="text-[11px] text-[#7A8A87]">{formatDateTimeWIB(m.created_at)}</p>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-sm font-extrabold ${
                      m.quantity >= 0 ? 'text-[#168A5B]' : 'text-[#C83A3A]'
                    }`}
                  >
                    {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
};
