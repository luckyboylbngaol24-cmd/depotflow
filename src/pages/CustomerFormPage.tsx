import { Save } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { db } from '../data/dexieDb';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { AppShell } from '../layouts/AppShell';
import { createCustomer, updateCustomer } from '../services/customerService';

export const CustomerFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [defaultDueDays, setDefaultDueDays] = useState<string>('7');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    void db.customers.get(id).then((c) => {
      if (c) {
        setName(c.name);
        setPhone(c.phone);
        setAddress(c.address);
        setNotes(c.notes);
        setDefaultDueDays(c.default_due_days === null ? 'none' : String(c.default_due_days));
        setIsActive(c.is_active);
      }
    });
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const dueDaysNum = defaultDueDays === 'none' ? null : Number.parseInt(defaultDueDays, 10);
      if (isEdit && id) {
        await updateCustomer(ownerId, id, {
          name,
          phone,
          address,
          notes,
          default_due_days: dueDaysNum,
          is_active: isActive,
        });
        showToast('Data pelanggan diperbarui');
        navigate(`/customers/${id}`, { replace: true });
      } else {
        const created = await createCustomer(ownerId, {
          name,
          phone,
          address,
          notes,
          default_due_days: dueDaysNum,
          is_active: true,
        });
        showToast('Pelanggan baru ditambahkan');
        navigate(`/customers/${created.id}`, { replace: true });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title={isEdit ? 'Edit Pelanggan' : 'Tambah Pelanggan'} showBack>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Nama Pelanggan"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. Pak Budi Santoso / Warung Berkah"
          />
          <Input
            label="Nomor WhatsApp"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812..."
            hint="Digunakan untuk tombol Tagih via WhatsApp"
          />
          <Textarea
            label="Alamat Pengantaran"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Jl. Melati No. 12, RT 03"
          />
          <Textarea
            label="Catatan Alamat / Preferensi"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Patokan rumah, pagar warna, dll."
          />
          <Select
            label="Termin Jatuh Tempo Default"
            value={defaultDueDays}
            onChange={(e) => setDefaultDueDays(e.target.value)}
          >
            <option value="0">Hari ini (0 hari)</option>
            <option value="3">3 hari</option>
            <option value="7">7 hari</option>
            <option value="14">14 hari</option>
            <option value="30">30 hari</option>
            <option value="none">Tanpa batas jatuh tempo tetap</option>
          </Select>

          {isEdit && (
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-[#F5F5F7]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-indigo-600 dark:accent-indigo-400"
              />
              Pelanggan aktif
            </label>
          )}

          <Button type="submit" fullWidth size="lg" loading={saving}>
            <Save className="h-4 w-4" />
            {isEdit ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
          </Button>
        </form>
      </Card>
    </AppShell>
  );
};
