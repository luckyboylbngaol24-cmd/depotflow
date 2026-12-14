import { z } from 'zod';

export const customerSchema = z.object({
  name: z.string().trim().min(2, { message: 'Nama pelanggan minimal 2 karakter' }),
  phone: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
  default_due_days: z.number().int().min(0).max(365).nullable().optional().default(null),
  is_active: z.boolean().optional().default(true),
});

export const saleItemInputSchema = z.object({
  product_id: z.string().nullable(),
  product_name: z.string().trim().min(1, { message: 'Nama produk wajib diisi' }),
  quantity: z.number().int().min(1, { message: 'Jumlah minimal 1' }),
  unit_price: z.number().int().min(0, { message: 'Harga satuan tidak boleh negatif' }),
});

export const createSaleSchema = z
  .object({
    customer_id: z.string().nullable(),
    transaction_date: z.string().min(1, { message: 'Tanggal transaksi wajib diisi' }),
    items: z.array(saleItemInputSchema).min(1, { message: 'Minimal 1 item penjualan' }),
    discount: z.number().int().min(0, { message: 'Diskon tidak boleh negatif' }),
    payment_method: z.enum(['cash', 'bank_transfer', 'qris', 'credit', 'partial']),
    paid_amount: z.number().int().min(0, { message: 'Nominal bayar tidak boleh negatif' }),
    wallet_id: z.string().nullable(),
    due_date: z.string().nullable(),
    reminder_enabled: z.boolean().default(true),
    notes: z.string().optional().default(''),
    deduct_filled_stock: z.boolean().default(false),
    empty_returned_count: z.number().int().min(0).default(0),
    allow_negative_stock: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    const subtotal = val.items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
    if (val.discount > subtotal) {
      ctx.addIssue({
        code: 'custom',
        path: ['discount'],
        message: 'Diskon tidak boleh melebihi subtotal penjualan',
      });
    }
    const total = subtotal - val.discount;
    if (val.paid_amount > total) {
      ctx.addIssue({
        code: 'custom',
        path: ['paid_amount'],
        message: 'Nominal dibayar tidak boleh melebihi total tagihan',
      });
    }
    const outstanding = total - val.paid_amount;
    if (outstanding > 0 && !val.customer_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['customer_id'],
        message: 'Transaksi kredit/bayar sebagian wajib memilih pelanggan',
      });
    }
    if (val.paid_amount > 0 && !val.wallet_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['wallet_id'],
        message: 'Pilih wallet penerima untuk pembayaran yang diterima',
      });
    }
  });

export const debtPaymentSchema = z
  .object({
    customer_id: z.string().min(1, { message: 'Pilih pelanggan terlebih dahulu' }),
    wallet_id: z.string().min(1, { message: 'Wallet penerima wajib dipilih' }),
    payment_method: z.enum(['cash', 'bank_transfer', 'qris']),
    payment_date: z.string().min(1, { message: 'Tanggal pembayaran wajib diisi' }),
    amount: z.number().int().positive({ message: 'Nominal pembayaran harus lebih dari Rp0' }),
    notes: z.string().optional().default(''),
    allocations: z
      .array(
        z.object({
          receivable_id: z.string().min(1),
          amount: z.number().int().positive(),
        }),
      )
      .min(1, { message: 'Pilih minimal 1 tagihan untuk dibayar' }),
  })
  .superRefine((val, ctx) => {
    const sum = val.allocations.reduce((s, a) => s + a.amount, 0);
    if (sum !== val.amount) {
      ctx.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: 'Total alokasi tagihan harus sama persis dengan nominal pembayaran',
      });
    }
  });

export const expenseSchema = z.object({
  category_id: z.string().min(1, { message: 'Pilih kategori pengeluaran' }),
  wallet_id: z.string().min(1, { message: 'Pilih wallet sumber dana' }),
  amount: z.number().int().positive({ message: 'Nominal pengeluaran harus lebih dari Rp0' }),
  expense_date: z.string().min(1, { message: 'Tanggal pengeluaran wajib diisi' }),
  description: z.string().trim().optional().default(''),
  receipt_url: z.string().nullable().optional().default(null),
});

export const walletIncomeSchema = z.object({
  wallet_id: z.string().min(1, { message: 'Pilih wallet tujuan' }),
  transaction_type: z.enum(['capital_in', 'loan_in', 'other_income']),
  amount: z.number().int().positive({ message: 'Nominal pemasukan harus lebih dari Rp0' }),
  transaction_date: z.string().min(1, { message: 'Tanggal pemasukan wajib diisi' }),
  description: z.string().trim().min(2, { message: 'Keterangan wajib diisi' }),
});

export const walletTransferSchema = z
  .object({
    source_wallet_id: z.string().min(1, { message: 'Pilih wallet asal' }),
    destination_wallet_id: z.string().min(1, { message: 'Pilih wallet tujuan' }),
    amount: z.number().int().positive({ message: 'Nominal transfer harus lebih dari Rp0' }),
    transfer_date: z.string().min(1, { message: 'Tanggal transfer wajib diisi' }),
    notes: z.string().optional().default(''),
    confirm_overdraft: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.source_wallet_id === val.destination_wallet_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['destination_wallet_id'],
        message: 'Wallet asal dan tujuan tidak boleh sama',
      });
    }
  });

export const inventoryAdjustmentSchema = z.object({
  inventory_id: z.string().min(1, { message: 'Pilih jenis stok galon' }),
  movement_type: z.enum(['add', 'reduce', 'damage', 'loss', 'correction']),
  quantity: z.number().int().positive({ message: 'Jumlah penyesuaian minimal 1 galon' }),
  notes: z.string().trim().min(3, { message: 'Catatan alasan penyesuaian wajib diisi (minimal 3 karakter)' }),
  allow_negative: z.boolean().optional().default(false),
});

export const deliveryOrderSchema = z.object({
  customer_id: z.string().nullable().optional().default(null),
  customer_name: z.string().trim().min(2, { message: 'Nama pelanggan wajib diisi' }),
  phone: z.string().trim().optional().default(''),
  address: z.string().trim().min(3, { message: 'Alamat pengantaran wajib diisi' }),
  quantity: z.number().int().positive({ message: 'Jumlah galon minimal 1' }),
  delivery_date: z.string().min(1, { message: 'Waktu pesanan wajib diisi' }),
  delivery_fee: z.number().int().min(0).default(0),
  notes: z.string().optional().default(''),
});
