// Supabase Edge Function: setup-owner
// Membuat akun pemilik tunggal secara aman HANYA jika belum ada pemilik terdaftar.
// Tidak pernah mengizinkan public signup bebas setelah pemilik pertama dibuat.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Cek apakah sudah ada owner
    const { count, error: countErr } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    if (countErr) throw countErr;
    if ((count ?? 0) > 0) {
      return new Response(
        JSON.stringify({ error: 'Akun pemilik sudah terdaftar. Gunakan halaman Login.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const body = await req.json();
    const {
      email,
      password,
      businessName,
      ownerName,
      phone = '',
      address = '',
      defaultPrice = 5000,
      initialCash = 0,
      initialBank = 0,
      initialEwallet = 0,
      initialFilled = 0,
      initialEmpty = 0,
      trackStock = false,
    } = body;

    if (!email || !password || String(password).length < 8 || !ownerName || !businessName) {
      return new Response(
        JSON.stringify({ error: 'Email, password minimal 8 karakter, nama pemilik, dan nama depot wajib diisi.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'owner', owner_name: ownerName },
    });

    if (createErr || !created.user) {
      throw createErr ?? new Error('Gagal membuat user pemilik');
    }

    const ownerId = created.user.id;

    await admin.from('profiles').insert({
      owner_id: ownerId,
      business_name: businessName,
      owner_name: ownerName,
      phone,
      address,
      timezone: 'Asia/Jakarta',
    });

    await admin.from('app_settings').insert({
      owner_id: ownerId,
      default_price: Number(defaultPrice) || 5000,
      reminder_enabled: true,
      reminder_time: '09:00',
      default_reminder_frequency: 'daily',
      currency: 'IDR',
      auto_deduct_filled: Boolean(trackStock),
      auto_add_empty_on_return: Boolean(trackStock),
    });

    await admin.from('notification_preferences').insert({
      owner_id: ownerId,
      reminder_enabled: true,
      reminder_time: '09:00',
      timezone: 'Asia/Jakarta',
      push_enabled: false,
    });

    await admin.from('products').insert({
      owner_id: ownerId,
      name: 'Air Isi Ulang',
      price: Number(defaultPrice) || 5000,
      unit: 'galon',
      is_active: true,
    });

    await admin.from('wallets').insert([
      { owner_id: ownerId, name: 'Kas Tunai', type: 'cash', initial_balance: initialCash, current_balance: initialCash },
      { owner_id: ownerId, name: 'Rekening Bank', type: 'bank', initial_balance: initialBank, current_balance: initialBank },
      { owner_id: ownerId, name: 'E-Wallet / QRIS', type: 'ewallet', initial_balance: initialEwallet, current_balance: initialEwallet },
    ]);

    await admin.from('inventory').insert([
      { owner_id: ownerId, item_type: 'filled_gallon', initial_quantity: initialFilled, current_quantity: initialFilled },
      { owner_id: ownerId, item_type: 'empty_gallon', initial_quantity: initialEmpty, current_quantity: initialEmpty },
    ]);

    const categories = [
      { name: 'Bensin', kind: 'operational' },
      { name: 'Listrik', kind: 'operational' },
      { name: 'Air Baku', kind: 'operational' },
      { name: 'Maintenance Filter', kind: 'operational' },
      { name: 'Pembelian Galon Baru', kind: 'operational' },
      { name: 'Tutup Galon', kind: 'operational' },
      { name: 'Perawatan Mesin', kind: 'operational' },
      { name: 'Gaji', kind: 'operational' },
      { name: 'Pengiriman', kind: 'operational' },
      { name: 'Pembelian Perlengkapan', kind: 'operational' },
      { name: 'Biaya Lainnya', kind: 'operational' },
      { name: 'Pengambilan Pribadi / Prive', kind: 'equity' },
      { name: 'Pembayaran Pinjaman', kind: 'financing' },
    ];

    await admin.from('expense_categories').insert(
      categories.map((c) => ({ owner_id: ownerId, name: c.name, kind: c.kind, is_active: true })),
    );

    return new Response(
      JSON.stringify({ status: 'ok', ownerId }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
