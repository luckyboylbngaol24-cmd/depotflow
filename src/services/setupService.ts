import { clearAllDepotTables, db } from '../data/dexieDb';
import { isSupabaseConfigured, supabase } from '../data/supabaseClient';
import { generateUUID, hashPasswordLocal } from '../lib/crypto';
import { addDaysToWibKey, toWibDateKey, wibDateInputToIso } from '../lib/date';
import { generateInvoiceNumber } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';
import { type AuthSessionState, saveLocalSessionCache } from './authService';
import {
  buildDefaultExpenseCategories,
  buildDefaultInventory,
  buildDefaultNotificationPref,
  buildDefaultProducts,
  buildDefaultProfile,
  buildDefaultSettings,
  buildDefaultWallets,
} from './seedDefaults';

export interface InitialSetupInput {
  email?: string;
  password?: string;
  businessName: string;
  ownerName: string;
  phone: string;
  address: string;
  defaultPrice: number;
  initialCash: number;
  initialBank: number;
  initialEwallet: number;
  initialFilled?: number;
  initialEmpty?: number;
  trackStock?: boolean;
  enableLock?: boolean;
  allowOverwriteExisting?: boolean;
}

export async function runInitialSetup(input: InitialSetupInput): Promise<AuthSessionState> {
  const shouldLock = isSupabaseConfigured
    ? true
    : (input.enableLock ?? Boolean(input.password && input.password.length > 0));

  if (!input.allowOverwriteExisting) {
    const [existingProfiles, existingSales, existingCustomers] = await Promise.all([
      db.profiles.count(),
      db.sales.count(),
      db.customers.count(),
    ]);
    if (existingProfiles > 0 || existingSales > 0 || existingCustomers > 0) {
      throw new Error(
        'Data depot lokal sudah tersimpan di perangkat ini. Jangan jalankan setup ulang agar data tidak terhapus.',
      );
    }
  }

  if (!input.businessName.trim() || !input.ownerName.trim()) {
    throw new Error('Nama depot dan nama pemilik wajib diisi.');
  }

  let cleanEmail = (input.email ?? '').trim().toLowerCase();
  let secretForHash = input.password ?? '';

  if (shouldLock) {
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Masukkan alamat email pemilik yang valid.');
    }
    if (secretForHash.length < 8) {
      throw new Error('Kata sandi minimal 8 karakter.');
    }
  } else {
    if (!cleanEmail) {
      cleanEmail = 'lokal@depotflow.app';
    }
    secretForHash = generateUUID();
  }

  let ownerId = generateUUID();
  let mode: 'supabase' | 'local' = 'local';

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.functions.invoke('setup-owner', {
      body: {
        email: cleanEmail,
        password: secretForHash,
        businessName: input.businessName.trim(),
        ownerName: input.ownerName.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        defaultPrice: input.defaultPrice,
        initialCash: input.initialCash,
        initialBank: input.initialBank,
        initialEwallet: input.initialEwallet,
        initialFilled: input.initialFilled ?? 0,
        initialEmpty: input.initialEmpty ?? 0,
        trackStock: input.trackStock ?? false,
      },
    });
    if (error) {
      throw new Error(error.message || 'Gagal mendaftarkan pemilik di server Supabase.');
    }
    const resp = data as { ownerId?: string; error?: string } | null;
    if (resp?.error) {
      throw new Error(resp.error);
    }
    if (resp?.ownerId) {
      ownerId = resp.ownerId;
    }

    const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: secretForHash,
    });
    if (loginErr || !loginData.user) {
      throw new Error(loginErr?.message || 'Setup berhasil tetapi gagal login otomatis.');
    }
    ownerId = loginData.user.id;
    mode = 'supabase';
  }

  const { hash, salt } = await hashPasswordLocal(secretForHash);
  const now = new Date().toISOString();

  await clearAllDepotTables();

  if (mode === 'supabase') {
    await syncEngine.pullFromServer(ownerId);
    await db.local_auth.put({
      id: 'owner',
      owner_id: ownerId,
      email: cleanEmail,
      password_hash: hash,
      password_salt: salt,
      mode: 'supabase',
      lock_enabled: true,
      updated_at: now,
    });
  } else {
    const profile = buildDefaultProfile({
      ownerId,
      businessName: input.businessName.trim(),
      ownerName: input.ownerName.trim(),
      phone: input.phone.trim(),
      address: input.address.trim(),
    });
    const settings = buildDefaultSettings({
      ownerId,
      defaultPrice: input.defaultPrice || 5000,
      isDemoData: false,
      trackStock: input.trackStock ?? false,
    });
    const notifPref = buildDefaultNotificationPref(ownerId);
    const products = buildDefaultProducts(ownerId, input.defaultPrice || 5000);
    const wallets = buildDefaultWallets(ownerId, {
      cash: input.initialCash,
      bank: input.initialBank,
      ewallet: input.initialEwallet,
    });
    const inventory = buildDefaultInventory(ownerId, {
      filled: input.initialFilled ?? 0,
      empty: input.initialEmpty ?? 0,
    });
    const categories = buildDefaultExpenseCategories(ownerId);

    await db.transaction(
      'rw',
      [
        db.profiles,
        db.app_settings,
        db.notification_preferences,
        db.products,
        db.wallets,
        db.inventory,
        db.expense_categories,
        db.local_auth,
      ],
      async () => {
        await db.profiles.put(profile);
        await db.app_settings.put(settings);
        await db.notification_preferences.put(notifPref);
        await db.products.bulkPut(products);
        await db.wallets.bulkPut(wallets);
        await db.inventory.bulkPut(inventory);
        await db.expense_categories.bulkPut(categories);
        await db.local_auth.put({
          id: 'owner',
          owner_id: ownerId,
          email: cleanEmail,
          password_hash: hash,
          password_salt: salt,
          mode: 'local',
          lock_enabled: shouldLock,
          updated_at: now,
        });
      },
    );
  }

  const session: AuthSessionState = { ownerId, email: cleanEmail, mode, lockEnabled: shouldLock };
  saveLocalSessionCache(session);
  await syncEngine.notifyListeners();
  return session;
}

/**
 * Memuat Data Contoh (Demo) HANYA jika diminta secara eksplisit oleh pengguna.
 * Seluruh angka demo diberi penanda `is_demo_data: true` dan bisa dihapus/reset kapan saja.
 */
export async function seedExplicitDemoData(ownerId: string): Promise<void> {
  const existingSettings = await db.app_settings.where('owner_id').equals(ownerId).first();
  if (!existingSettings) {
    throw new Error('Setup awal belum dijalankan.');
  }

  const today = toWibDateKey();
  const yesterday = addDaysToWibKey(today, -1);
  const twoDaysAgo = addDaysToWibKey(today, -2);
  const now = new Date().toISOString();

  const wallets = await db.wallets.where('owner_id').equals(ownerId).toArray();
  const cashWallet = wallets.find((w) => w.type === 'cash') ?? wallets[0];
  const bankWallet = wallets.find((w) => w.type === 'bank') ?? wallets[0];
  const product = (await db.products.where('owner_id').equals(ownerId).first())!;
  const categories = await db.expense_categories.where('owner_id').equals(ownerId).toArray();
  const bensinCat = categories.find((c) => c.name === 'Bensin') ?? categories[0];
  const listrikCat = categories.find((c) => c.name === 'Listrik') ?? categories[0];
  const filledInv = await db.inventory.where('owner_id').equals(ownerId).filter((i) => i.item_type === 'filled_gallon').first();

  const custBudiId = generateUUID();
  const custSitiId = generateUUID();
  const custWarungId = generateUUID();

  const sale1Id = generateUUID();
  const sale2Id = generateUUID();
  const sale3Id = generateUUID();

  const rec2Id = generateUUID();
  const rec3Id = generateUUID();

  const pay1Id = generateUUID();
  const pay2Id = generateUUID();
  const exp1Id = generateUUID();

  await db.transaction(
    'rw',
    [
      db.app_settings,
      db.customers,
      db.sales,
      db.sale_items,
      db.payments,
      db.payment_allocations,
      db.receivables,
      db.expenses,
      db.wallets,
      db.wallet_transactions,
      db.inventory,
      db.inventory_movements,
      db.delivery_orders,
      db.audit_logs,
    ],
    async () => {
      await db.app_settings.update(existingSettings.id, { is_demo_data: true, updated_at: now });

      await db.customers.bulkPut([
        {
          id: custBudiId,
          owner_id: ownerId,
          name: 'Pak Budi Santoso (Demo)',
          phone: '081234567890',
          address: 'Jl. Melati No. 14, RT 02',
          notes: 'Langganan rumah tangga',
          default_due_days: 7,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        {
          id: custSitiId,
          owner_id: ownerId,
          name: 'Ibu Siti Aminah (Demo)',
          phone: '081398765432',
          address: 'Jl. Kenanga Blok B3',
          notes: 'Pagar hijau',
          default_due_days: 3,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        {
          id: custWarungId,
          owner_id: ownerId,
          name: 'Warung Makan Berkah (Demo)',
          phone: '085211223344',
          address: 'Pasar Baru Kios 8',
          notes: 'Order rutin 10 galon',
          default_due_days: 7,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ]);

      // Sale 1: Tunai 10 galon hari ini = Rp50.000
      await db.sales.put({
        id: sale1Id,
        owner_id: ownerId,
        invoice_number: generateInvoiceNumber(wibDateInputToIso(today, '08:30')),
        customer_id: custSitiId,
        transaction_date: wibDateInputToIso(today, '08:30'),
        subtotal: 50000,
        discount: 0,
        total_amount: 50000,
        paid_amount: 50000,
        payment_method: 'cash',
        status: 'completed',
        void_reason: null,
        voided_at: null,
        notes: 'Data Demo: Penjualan tunai',
        created_at: now,
        updated_at: now,
      });
      await db.sale_items.put({
        id: generateUUID(),
        owner_id: ownerId,
        sale_id: sale1Id,
        product_id: product.id,
        product_name: product.name,
        quantity: 10,
        unit_price: 5000,
        subtotal: 50000,
      });
      await db.payments.put({
        id: pay1Id,
        owner_id: ownerId,
        customer_id: custSitiId,
        sale_id: sale1Id,
        wallet_id: cashWallet.id,
        payment_date: wibDateInputToIso(today, '08:30'),
        amount: 50000,
        payment_method: 'cash',
        status: 'valid',
        notes: 'Data Demo',
        created_at: now,
      });
      await db.payment_allocations.put({
        id: generateUUID(),
        owner_id: ownerId,
        payment_id: pay1Id,
        sale_id: sale1Id,
        receivable_id: null,
        allocated_amount: 50000,
        created_at: now,
      });
      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: cashWallet.id,
        transaction_type: 'sale_payment',
        direction: 'in',
        reference_type: 'sale',
        reference_id: sale1Id,
        amount: 50000,
        transaction_date: wibDateInputToIso(today, '08:30'),
        description: 'Penjualan Tunai Ibu Siti (Demo)',
        created_at: now,
      });

      // Sale 2: Partial 20 galon = Rp100.000, bayar DP Rp25.000, sisa Rp75.000 jatuh tempo hari ini
      await db.sales.put({
        id: sale2Id,
        owner_id: ownerId,
        invoice_number: generateInvoiceNumber(wibDateInputToIso(yesterday, '11:15')),
        customer_id: custBudiId,
        transaction_date: wibDateInputToIso(yesterday, '11:15'),
        subtotal: 100000,
        discount: 0,
        total_amount: 100000,
        paid_amount: 25000,
        payment_method: 'partial',
        status: 'completed',
        void_reason: null,
        voided_at: null,
        notes: 'Data Demo: Bayar sebagian',
        created_at: now,
        updated_at: now,
      });
      await db.sale_items.put({
        id: generateUUID(),
        owner_id: ownerId,
        sale_id: sale2Id,
        product_id: product.id,
        product_name: product.name,
        quantity: 20,
        unit_price: 5000,
        subtotal: 100000,
      });
      await db.payments.put({
        id: pay2Id,
        owner_id: ownerId,
        customer_id: custBudiId,
        sale_id: sale2Id,
        wallet_id: bankWallet.id,
        payment_date: wibDateInputToIso(yesterday, '11:15'),
        amount: 25000,
        payment_method: 'bank_transfer',
        status: 'valid',
        notes: 'DP Transfer Pak Budi (Demo)',
        created_at: now,
      });
      await db.receivables.put({
        id: rec2Id,
        owner_id: ownerId,
        sale_id: sale2Id,
        customer_id: custBudiId,
        total_amount: 100000,
        paid_amount: 25000,
        outstanding_amount: 75000,
        due_date: today,
        reminder_enabled: true,
        status: 'partially_paid',
        notes: 'Data Demo: Jatuh tempo hari ini',
        created_at: now,
        updated_at: now,
      });
      await db.payment_allocations.put({
        id: generateUUID(),
        owner_id: ownerId,
        payment_id: pay2Id,
        sale_id: sale2Id,
        receivable_id: rec2Id,
        allocated_amount: 25000,
        created_at: now,
      });
      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: bankWallet.id,
        transaction_type: 'sale_payment',
        direction: 'in',
        reference_type: 'sale',
        reference_id: sale2Id,
        amount: 25000,
        transaction_date: wibDateInputToIso(yesterday, '11:15'),
        description: 'DP Penjualan Pak Budi (Demo)',
        created_at: now,
      });

      // Sale 3: Kredit penuh 10 galon = Rp50.000 jatuh tempo kemarin (Overdue)
      await db.sales.put({
        id: sale3Id,
        owner_id: ownerId,
        invoice_number: generateInvoiceNumber(wibDateInputToIso(twoDaysAgo, '14:00')),
        customer_id: custWarungId,
        transaction_date: wibDateInputToIso(twoDaysAgo, '14:00'),
        subtotal: 50000,
        discount: 0,
        total_amount: 50000,
        paid_amount: 0,
        payment_method: 'credit',
        status: 'completed',
        void_reason: null,
        voided_at: null,
        notes: 'Data Demo: Kredit terlambat',
        created_at: now,
        updated_at: now,
      });
      await db.sale_items.put({
        id: generateUUID(),
        owner_id: ownerId,
        sale_id: sale3Id,
        product_id: product.id,
        product_name: product.name,
        quantity: 10,
        unit_price: 5000,
        subtotal: 50000,
      });
      await db.receivables.put({
        id: rec3Id,
        owner_id: ownerId,
        sale_id: sale3Id,
        customer_id: custWarungId,
        total_amount: 50000,
        paid_amount: 0,
        outstanding_amount: 50000,
        due_date: yesterday,
        reminder_enabled: true,
        status: 'overdue',
        notes: 'Data Demo: Tagihan terlambat',
        created_at: now,
        updated_at: now,
      });

      // Expense 1: Bensin Rp20.000 dari Kas Tunai
      await db.expenses.put({
        id: exp1Id,
        owner_id: ownerId,
        category_id: bensinCat.id,
        wallet_id: cashWallet.id,
        amount: 20000,
        expense_date: wibDateInputToIso(today, '07:45'),
        description: 'Bensin motor antar galon (Demo)',
        receipt_url: null,
        status: 'valid',
        created_at: now,
      });
      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: cashWallet.id,
        transaction_type: 'expense',
        direction: 'out',
        reference_type: 'expense',
        reference_id: exp1Id,
        amount: 20000,
        transaction_date: wibDateInputToIso(today, '07:45'),
        description: `${bensinCat.name} - Bensin motor antar galon (Demo)`,
        created_at: now,
      });

      // Expense 2: Listrik Rp35.000 kemarin dari Bank
      const exp2Id = generateUUID();
      await db.expenses.put({
        id: exp2Id,
        owner_id: ownerId,
        category_id: listrikCat.id,
        wallet_id: bankWallet.id,
        amount: 35000,
        expense_date: wibDateInputToIso(yesterday, '10:00'),
        description: 'Token listrik mesin RO (Demo)',
        receipt_url: null,
        status: 'valid',
        created_at: now,
      });
      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: bankWallet.id,
        transaction_type: 'expense',
        direction: 'out',
        reference_type: 'expense',
        reference_id: exp2Id,
        amount: 35000,
        transaction_date: wibDateInputToIso(yesterday, '10:00'),
        description: `${listrikCat.name} - Token listrik mesin RO (Demo)`,
        created_at: now,
      });

      // Update wallet balances safely
      await db.wallets.update(cashWallet.id, {
        current_balance: cashWallet.current_balance + 50000 - 20000,
        updated_at: now,
      });
      if (bankWallet.id !== cashWallet.id) {
        await db.wallets.update(bankWallet.id, {
          current_balance: bankWallet.current_balance + 25000 - 35000,
          updated_at: now,
        });
      } else {
        await db.wallets.update(cashWallet.id, {
          current_balance: cashWallet.current_balance + 50000 - 20000 + 25000 - 35000,
          updated_at: now,
        });
      }

      // Delivery orders today
      await db.delivery_orders.bulkPut([
        {
          id: generateUUID(),
          owner_id: ownerId,
          customer_id: custWarungId,
          customer_name: 'Warung Makan Berkah (Demo)',
          phone: '085211223344',
          address: 'Pasar Baru Kios 8',
          quantity: 8,
          delivery_date: wibDateInputToIso(today, '10:30'),
          delivery_fee: 0,
          status: 'pending',
          notes: 'Antar sebelum jam makan siang',
          sale_id: null,
          created_at: now,
          updated_at: now,
        },
        {
          id: generateUUID(),
          owner_id: ownerId,
          customer_id: custBudiId,
          customer_name: 'Pak Budi Santoso (Demo)',
          phone: '081234567890',
          address: 'Jl. Melati No. 14, RT 02',
          quantity: 4,
          delivery_date: wibDateInputToIso(today, '13:00'),
          delivery_fee: 2000,
          status: 'on_delivery',
          notes: 'Titip di teras jika rumah sepi',
          sale_id: null,
          created_at: now,
          updated_at: now,
        },
      ]);

      if (filledInv && filledInv.current_quantity < 40) {
        const added = 50 - filledInv.current_quantity;
        await db.inventory.update(filledInv.id, { current_quantity: 50, updated_at: now });
        await db.inventory_movements.put({
          id: generateUUID(),
          owner_id: ownerId,
          inventory_id: filledInv.id,
          movement_type: 'add',
          quantity: added,
          reference_type: 'demo_seed',
          reference_id: null,
          notes: 'Pengisian awal stok galon demo',
          created_at: now,
        });
      }
    },
  );
}
