import { Fuel, Plus, Truck } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import type { DeliveryStatus } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, useDeliveryOrders } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatDateTimeWIB, toWibDateKey, toWibTimeString, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { createDeliveryOrder } from '../services/deliveryService';

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  pending: 'Menunggu',
  processing: 'Sedang Diisi',
  on_delivery: 'Dalam Pengantaran',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

const STATUS_VARIANT: Record<DeliveryStatus, 'neutral' | 'teal' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  processing: 'teal',
  on_delivery: 'teal',
  completed: 'success',
  cancelled: 'danger',
};

export const DeliveryOrdersPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const orders = useDeliveryOrders(ownerId) ?? [];
  const customers = (useCustomers(ownerId) ?? []).filter((c) => c.is_active);

  const [tab, setTab] = useState<'today' | 'active' | 'all'>('today');
  const [openModal, setOpenModal] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [quantity, setQuantity] = useState(2);
  const [deliveryDate, setDeliveryDate] = useState(toWibDateKey());
  const [deliveryTime, setDeliveryTime] = useState(toWibTimeString());
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const today = toWibDateKey();

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (tab === 'today') return toWibDateKey(o.delivery_date) === today;
      if (tab === 'active') return o.status === 'pending' || o.status === 'processing' || o.status === 'on_delivery';
      return true;
    });
  }, [orders, tab, today]);

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const c = customers.find((x) => x.id === cid);
    if (c) {
      setCustomerName(c.name);
      setPhone(c.phone);
      setAddress(c.address);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createDeliveryOrder(ownerId, {
        customer_id: customerId || null,
        customer_name: customerName,
        phone,
        address,
        quantity,
        delivery_date: wibDateInputToIso(deliveryDate, deliveryTime),
        delivery_fee: deliveryFee,
        notes,
      });
      showToast('Pesanan pengantaran ditambahkan!');
      setOpenModal(false);
      setCustomerId('');
      setCustomerName('');
      setPhone('');
      setAddress('');
      setQuantity(2);
      setDeliveryFee(0);
      setNotes('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat pesanan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Pesanan Pengantaran"
      subtitle="Daftar antar galon ke pelanggan"
      showBack
      backTo="/more"
      rightSlot={
        <Button size="sm" onClick={() => setOpenModal(true)}>
          <Plus className="h-4 w-4" />
          Pesanan
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12 p-3 text-xs text-indigo-600 dark:text-indigo-400">
          <span className="flex items-center gap-2">
            <Fuel className="h-4 w-4 shrink-0" />
            Biaya bensin pengantaran dicatat terpisah di Pengeluaran agar tidak tercatat ganda.
          </span>
          <Link to="/expenses/new" className="shrink-0 font-bold underline">
            Catat Bensin
          </Link>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {[
            { id: 'today' as const, label: 'Hari Ini' },
            { id: 'active' as const, label: 'Belum Selesai' },
            { id: 'all' as const, label: 'Semua Pesanan' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold',
                tab === t.id
                  ? 'bg-[#4338CA] text-white dark:bg-indigo-500 dark:text-white'
                  : 'border border-black/[0.08] dark:border-white/[0.12] bg-white text-slate-600 dark:bg-[#2C2C2E] dark:text-[#AEAEB2]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-6 w-6" />}
            title="Belum ada pesanan pengantaran"
            description="Catat pesanan antar galon pelanggan agar tidak ada pengantaran yang terlewat."
            action={<Button onClick={() => setOpenModal(true)}>Tambah Pesanan Antar</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((o) => (
              <Link key={o.id} to={`/deliveries/${o.id}`} className="block">
                <Card className="space-y-1.5 transition-colors hover:border-indigo-500/30 dark:border-indigo-400/30">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                          {o.customer_name}
                        </span>
                        <Badge variant={STATUS_VARIANT[o.status]}>{STATUS_LABEL[o.status]}</Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-[#98989D]">{o.address}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="tabular-nums text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                        {o.quantity} galon
                      </span>
                      {o.delivery_fee > 0 && (
                        <p className="tabular-nums text-[11px] text-slate-500 dark:text-[#98989D]">
                          Ongkir {formatIDR(o.delivery_fee)}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-[#8E8E93]">
                    Jadwal: {formatDateTimeWIB(o.delivery_date)}
                    {o.notes ? ` · ${o.notes}` : ''}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog open={openModal} onClose={() => setOpenModal(false)} title="Pesanan Pengantaran Baru">
        <form onSubmit={handleCreate} className="space-y-3">
          <Select
            label="Ambil dari Pelanggan Tersimpan (Opsional)"
            value={customerId}
            onChange={(e) => handleSelectCustomer(e.target.value)}
          >
            <option value="">-- Pelanggan Baru / Umum --</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Input
            label="Nama Pelanggan"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
          <Input
            label="Nomor Telepon / WA"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Textarea
            label="Alamat Pengantaran"
            required
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jumlah Galon"
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
            />
            <CurrencyInput
              label="Biaya Antar (Opsional)"
              value={deliveryFee}
              onChange={setDeliveryFee}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Antar"
              type="date"
              required
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
            />
            <Input
              label="Jam"
              type="time"
              required
              value={deliveryTime}
              onChange={(e) => setDeliveryTime(e.target.value)}
            />
          </div>
          <Textarea
            label="Catatan"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button type="submit" fullWidth size="lg" loading={saving}>
            Simpan Pesanan Pengantaran
          </Button>
        </form>
      </Dialog>
    </AppShell>
  );
};
