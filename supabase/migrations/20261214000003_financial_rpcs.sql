-- DepotFlow Atomic, Idempotent, Transaction-Safe Financial RPCs

-- 1. CREATE SALE ATOMIC
CREATE OR REPLACE FUNCTION public.rpc_create_sale(
  p_idempotency_key TEXT,
  p_sale_id UUID,
  p_invoice_number TEXT,
  p_customer_id UUID,
  p_transaction_date TIMESTAMPTZ,
  p_discount NUMERIC(14,2),
  p_payment_method TEXT,
  p_paid_amount NUMERIC(14,2),
  p_wallet_id UUID,
  p_due_date DATE,
  p_reminder_enabled BOOLEAN,
  p_notes TEXT,
  p_items JSONB,
  p_deduct_filled BOOLEAN,
  p_empty_returned INTEGER DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_subtotal NUMERIC(14,2) := 0;
  v_total NUMERIC(14,2);
  v_outstanding NUMERIC(14,2);
  v_item JSONB;
  v_total_qty INTEGER := 0;
  v_payment_id UUID := gen_random_uuid();
  v_receivable_id UUID := gen_random_uuid();
  v_filled_inv_id UUID;
  v_empty_inv_id UUID;
  v_filled_qty INTEGER;
  v_rec_status TEXT;
BEGIN
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT result_id INTO v_existing
  FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('status', 'duplicate', 'sale_id', v_existing);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_subtotal := v_subtotal + ((v_item->>'quantity')::INTEGER * (v_item->>'unit_price')::NUMERIC(14,2));
    v_total_qty := v_total_qty + (v_item->>'quantity')::INTEGER;
  END LOOP;

  IF v_total_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah galon harus lebih dari 0';
  END IF;

  IF p_discount < 0 OR p_discount > v_subtotal THEN
    RAISE EXCEPTION 'Diskon tidak valid';
  END IF;

  v_total := v_subtotal - p_discount;
  IF p_paid_amount < 0 OR p_paid_amount > v_total THEN
    RAISE EXCEPTION 'Nominal bayar tidak valid';
  END IF;

  v_outstanding := v_total - p_paid_amount;

  IF v_outstanding > 0 AND p_customer_id IS NULL THEN
    RAISE EXCEPTION 'Transaksi kredit/sebagian wajib memilih pelanggan';
  END IF;

  IF p_paid_amount > 0 AND p_wallet_id IS NULL THEN
    RAISE EXCEPTION 'Wallet penerima wajib dipilih untuk pembayaran';
  END IF;

  INSERT INTO public.sales (
    id, owner_id, invoice_number, customer_id, transaction_date,
    subtotal, discount, total_amount, paid_amount, payment_method, status, notes
  ) VALUES (
    p_sale_id, v_owner_id, p_invoice_number, p_customer_id, p_transaction_date,
    v_subtotal, p_discount, v_total, p_paid_amount, p_payment_method, 'completed', COALESCE(p_notes, '')
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO public.sale_items (
      id, owner_id, sale_id, product_id, product_name, quantity, unit_price, subtotal
    ) VALUES (
      COALESCE((v_item->>'id')::UUID, gen_random_uuid()),
      v_owner_id,
      p_sale_id,
      NULLIF(v_item->>'product_id', '')::UUID,
      v_item->>'product_name',
      (v_item->>'quantity')::INTEGER,
      (v_item->>'unit_price')::NUMERIC(14,2),
      (v_item->>'quantity')::INTEGER * (v_item->>'unit_price')::NUMERIC(14,2)
    );
  END LOOP;

  IF p_paid_amount > 0 THEN
    INSERT INTO public.payments (
      id, owner_id, customer_id, sale_id, wallet_id, payment_date, amount, payment_method, status, notes
    ) VALUES (
      v_payment_id, v_owner_id, p_customer_id, p_sale_id, p_wallet_id, p_transaction_date,
      p_paid_amount,
      CASE WHEN p_payment_method IN ('bank_transfer','qris') THEN p_payment_method ELSE 'cash' END,
      'valid',
      'Pembayaran penjualan ' || p_invoice_number
    );

    INSERT INTO public.payment_allocations (
      id, owner_id, payment_id, sale_id, allocated_amount
    ) VALUES (
      gen_random_uuid(), v_owner_id, v_payment_id, p_sale_id, p_paid_amount
    );

    UPDATE public.wallets
    SET current_balance = current_balance + p_paid_amount, updated_at = NOW()
    WHERE id = p_wallet_id AND owner_id = v_owner_id;

    INSERT INTO public.wallet_transactions (
      owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
    ) VALUES (
      v_owner_id, p_wallet_id, 'sale_payment', 'in', 'sale', p_sale_id, p_paid_amount, p_transaction_date,
      'Penjualan ' || p_invoice_number
    );
  END IF;

  IF v_outstanding > 0 THEN
    v_rec_status := CASE
      WHEN p_due_date IS NOT NULL AND p_due_date < (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE THEN 'overdue'
      WHEN p_paid_amount > 0 THEN 'partially_paid'
      ELSE 'unpaid'
    END;

    INSERT INTO public.receivables (
      id, owner_id, sale_id, customer_id, total_amount, paid_amount, outstanding_amount, due_date, reminder_enabled, status, notes
    ) VALUES (
      v_receivable_id, v_owner_id, p_sale_id, p_customer_id, v_total, p_paid_amount, v_outstanding,
      p_due_date, COALESCE(p_reminder_enabled, TRUE), v_rec_status, COALESCE(p_notes, '')
    );

    IF p_paid_amount > 0 THEN
      UPDATE public.payment_allocations SET receivable_id = v_receivable_id WHERE payment_id = v_payment_id;
    END IF;
  END IF;

  IF p_deduct_filled THEN
    SELECT id, current_quantity INTO v_filled_inv_id, v_filled_qty
    FROM public.inventory WHERE owner_id = v_owner_id AND item_type = 'filled_gallon' FOR UPDATE;
    IF FOUND THEN
      IF v_filled_qty < v_total_qty THEN
        RAISE EXCEPTION 'Stok galon isi tidak mencukupi (tersedia: %, butuh: %)', v_filled_qty, v_total_qty;
      END IF;
      UPDATE public.inventory SET current_quantity = current_quantity - v_total_qty, updated_at = NOW()
      WHERE id = v_filled_inv_id;
      INSERT INTO public.inventory_movements (owner_id, inventory_id, movement_type, quantity, reference_type, reference_id, notes)
      VALUES (v_owner_id, v_filled_inv_id, 'sale', -v_total_qty, 'sale', p_sale_id, 'Penjualan ' || p_invoice_number);
    END IF;
  END IF;

  IF COALESCE(p_empty_returned, 0) > 0 THEN
    SELECT id INTO v_empty_inv_id FROM public.inventory WHERE owner_id = v_owner_id AND item_type = 'empty_gallon' FOR UPDATE;
    IF FOUND THEN
      UPDATE public.inventory SET current_quantity = current_quantity + p_empty_returned, updated_at = NOW()
      WHERE id = v_empty_inv_id;
      INSERT INTO public.inventory_movements (owner_id, inventory_id, movement_type, quantity, reference_type, reference_id, notes)
      VALUES (v_owner_id, v_empty_inv_id, 'return_empty', p_empty_returned, 'sale', p_sale_id, 'Pengembalian galon kosong ' || p_invoice_number);
    END IF;
  END IF;

  INSERT INTO public.audit_logs (owner_id, entity_type, entity_id, action, new_data)
  VALUES (v_owner_id, 'sale', p_sale_id, 'create', jsonb_build_object('invoice', p_invoice_number, 'total', v_total, 'paid', p_paid_amount));

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'create_sale', p_sale_id);

  RETURN jsonb_build_object('status', 'created', 'sale_id', p_sale_id, 'outstanding', v_outstanding);
END;
$$;

-- 2. VOID SALE ATOMIC
CREATE OR REPLACE FUNCTION public.rpc_void_sale(
  p_idempotency_key TEXT,
  p_sale_id UUID,
  p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_sale RECORD;
  v_pay RECORD;
  v_mov RECORD;
  v_existing UUID;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF COALESCE(TRIM(p_reason), '') = '' THEN RAISE EXCEPTION 'Alasan pembatalan wajib diisi'; END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'sale_id', v_existing); END IF;

  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id AND owner_id = v_owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;
  IF v_sale.status = 'void' THEN RAISE EXCEPTION 'Transaksi sudah dibatalkan'; END IF;

  UPDATE public.sales
  SET status = 'void', void_reason = p_reason, voided_at = NOW(), updated_at = NOW()
  WHERE id = p_sale_id;

  -- Reverse allocated wallet payments linked to this sale (single or multi-invoice)
  FOR v_pay IN
    SELECT p.id AS payment_id, p.wallet_id, p.amount AS payment_amount, pa.allocated_amount
    FROM public.payments p
    JOIN public.payment_allocations pa ON pa.payment_id = p.id
    WHERE pa.sale_id = p_sale_id AND p.owner_id = v_owner_id AND p.status = 'valid'
  LOOP
    IF v_pay.payment_amount - v_pay.allocated_amount <= 0 THEN
      UPDATE public.payments SET amount = 0, status = 'void' WHERE id = v_pay.payment_id;
    ELSE
      UPDATE public.payments SET amount = amount - v_pay.allocated_amount WHERE id = v_pay.payment_id;
    END IF;

    UPDATE public.wallets
    SET current_balance = current_balance - v_pay.allocated_amount, updated_at = NOW()
    WHERE id = v_pay.wallet_id;

    INSERT INTO public.wallet_transactions (
      owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
    ) VALUES (
      v_owner_id, v_pay.wallet_id, 'sale_void_reversal', 'out', 'sale', p_sale_id, v_pay.allocated_amount, NOW(),
      'Pembatalan penjualan ' || v_sale.invoice_number || ': ' || p_reason
    );
  END LOOP;

  UPDATE public.receivables
  SET status = 'void', outstanding_amount = 0, reminder_enabled = FALSE, updated_at = NOW()
  WHERE sale_id = p_sale_id AND owner_id = v_owner_id;

  FOR v_mov IN
    SELECT * FROM public.inventory_movements
    WHERE reference_type IN ('sale', 'sale_edit') AND reference_id = p_sale_id AND owner_id = v_owner_id
  LOOP
    UPDATE public.inventory SET current_quantity = GREATEST(0, current_quantity - v_mov.quantity), updated_at = NOW()
    WHERE id = v_mov.inventory_id;
    INSERT INTO public.inventory_movements (owner_id, inventory_id, movement_type, quantity, reference_type, reference_id, notes)
    VALUES (v_owner_id, v_mov.inventory_id, 'void_reversal', -v_mov.quantity, 'sale_void', p_sale_id, 'Reversal pembatalan ' || v_sale.invoice_number);
  END LOOP;

  INSERT INTO public.audit_logs (owner_id, entity_type, entity_id, action, old_data, new_data)
  VALUES (v_owner_id, 'sale', p_sale_id, 'void', to_jsonb(v_sale), jsonb_build_object('status', 'void', 'reason', p_reason));

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'void_sale', p_sale_id);

  RETURN jsonb_build_object('status', 'voided', 'sale_id', p_sale_id);
END;
$$;

-- 3. COLLECT RECEIVABLE PAYMENT ATOMIC (Single or Multi-Invoice Allocation)
CREATE OR REPLACE FUNCTION public.rpc_collect_debt_payment(
  p_idempotency_key TEXT,
  p_payment_id UUID,
  p_customer_id UUID,
  p_wallet_id UUID,
  p_payment_method TEXT,
  p_payment_date TIMESTAMPTZ,
  p_amount NUMERIC(14,2),
  p_notes TEXT,
  p_allocations JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_alloc JSONB;
  v_sum_alloc NUMERIC(14,2) := 0;
  v_rec RECORD;
  v_alloc_amt NUMERIC(14,2);
  v_new_paid NUMERIC(14,2);
  v_new_out NUMERIC(14,2);
  v_new_status TEXT;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_wallet_id IS NULL THEN RAISE EXCEPTION 'Wallet penerima wajib dipilih'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal pembayaran harus lebih dari 0'; END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'payment_id', v_existing); END IF;

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    v_sum_alloc := v_sum_alloc + (v_alloc->>'amount')::NUMERIC(14,2);
  END LOOP;

  IF v_sum_alloc <> p_amount THEN
    RAISE EXCEPTION 'Total alokasi (% ) harus sama dengan nominal pembayaran (%)', v_sum_alloc, p_amount;
  END IF;

  INSERT INTO public.payments (
    id, owner_id, customer_id, sale_id, wallet_id, payment_date, amount, payment_method, status, notes
  ) VALUES (
    p_payment_id, v_owner_id, p_customer_id, NULL, p_wallet_id, p_payment_date, p_amount, p_payment_method, 'valid',
    COALESCE(p_notes, 'Pelunasan piutang')
  );

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    v_alloc_amt := (v_alloc->>'amount')::NUMERIC(14,2);
    SELECT * INTO v_rec FROM public.receivables
    WHERE id = (v_alloc->>'receivable_id')::UUID AND owner_id = v_owner_id FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Piutang tidak ditemukan'; END IF;
    IF v_rec.status IN ('paid','void') THEN RAISE EXCEPTION 'Tagihan sudah lunas atau dibatalkan'; END IF;
    IF v_alloc_amt > v_rec.outstanding_amount THEN
      RAISE EXCEPTION 'Alokasi melebihi sisa tagihan';
    END IF;

    v_new_paid := v_rec.paid_amount + v_alloc_amt;
    v_new_out := v_rec.outstanding_amount - v_alloc_amt;
    v_new_status := CASE
      WHEN v_new_out = 0 THEN 'paid'
      WHEN v_rec.due_date IS NOT NULL AND v_rec.due_date < (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE THEN 'overdue'
      ELSE 'partially_paid'
    END;

    UPDATE public.receivables
    SET paid_amount = v_new_paid,
        outstanding_amount = v_new_out,
        status = v_new_status,
        reminder_enabled = CASE WHEN v_new_out = 0 THEN FALSE ELSE reminder_enabled END,
        updated_at = NOW()
    WHERE id = v_rec.id;

    UPDATE public.sales
    SET paid_amount = paid_amount + v_alloc_amt, updated_at = NOW()
    WHERE id = v_rec.sale_id;

    INSERT INTO public.payment_allocations (
      owner_id, payment_id, sale_id, receivable_id, allocated_amount
    ) VALUES (
      v_owner_id, p_payment_id, v_rec.sale_id, v_rec.id, v_alloc_amt
    );
  END LOOP;

  -- Pembayaran piutang HANYA menambah saldo wallet, TIDAK menambah omzet penjualan
  UPDATE public.wallets SET current_balance = current_balance + p_amount, updated_at = NOW()
  WHERE id = p_wallet_id AND owner_id = v_owner_id;

  INSERT INTO public.wallet_transactions (
    owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
  ) VALUES (
    v_owner_id, p_wallet_id, 'debt_payment', 'in', 'payment', p_payment_id, p_amount, p_payment_date,
    COALESCE(NULLIF(p_notes, ''), 'Pembayaran piutang pelanggan')
  );

  INSERT INTO public.audit_logs (owner_id, entity_type, entity_id, action, new_data)
  VALUES (v_owner_id, 'payment', p_payment_id, 'collect_debt', jsonb_build_object('amount', p_amount, 'allocations', p_allocations));

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'collect_debt_payment', p_payment_id);

  RETURN jsonb_build_object('status', 'collected', 'payment_id', p_payment_id);
END;
$$;

-- 4. RECORD EXPENSE (or PRIVE / LOAN REPAYMENT) ATOMIC
CREATE OR REPLACE FUNCTION public.rpc_record_expense(
  p_idempotency_key TEXT,
  p_expense_id UUID,
  p_category_id UUID,
  p_wallet_id UUID,
  p_amount NUMERIC(14,2),
  p_expense_date TIMESTAMPTZ,
  p_description TEXT,
  p_receipt_url TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_cat RECORD;
  v_tx_type TEXT;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal pengeluaran harus lebih dari 0'; END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'expense_id', v_existing); END IF;

  SELECT * INTO v_cat FROM public.expense_categories WHERE id = p_category_id AND owner_id = v_owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kategori pengeluaran tidak ditemukan'; END IF;

  v_tx_type := CASE
    WHEN v_cat.kind = 'equity' THEN 'prive_out'
    WHEN v_cat.kind = 'financing' THEN 'loan_repayment'
    ELSE 'expense'
  END;

  INSERT INTO public.expenses (
    id, owner_id, category_id, wallet_id, amount, expense_date, description, receipt_url, status
  ) VALUES (
    p_expense_id, v_owner_id, p_category_id, p_wallet_id, p_amount, p_expense_date, COALESCE(p_description, ''), p_receipt_url, 'valid'
  );

  UPDATE public.wallets SET current_balance = current_balance - p_amount, updated_at = NOW()
  WHERE id = p_wallet_id AND owner_id = v_owner_id;

  INSERT INTO public.wallet_transactions (
    owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
  ) VALUES (
    v_owner_id, p_wallet_id, v_tx_type, 'out', 'expense', p_expense_id, p_amount, p_expense_date,
    v_cat.name || CASE WHEN COALESCE(p_description,'') <> '' THEN ' - ' || p_description ELSE '' END
  );

  INSERT INTO public.audit_logs (owner_id, entity_type, entity_id, action, new_data)
  VALUES (v_owner_id, 'expense', p_expense_id, 'create', jsonb_build_object('amount', p_amount, 'category', v_cat.name, 'kind', v_cat.kind));

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'record_expense', p_expense_id);

  RETURN jsonb_build_object('status', 'created', 'expense_id', p_expense_id);
END;
$$;

-- 5. RECORD WALLET INCOME (Capital, Loan, Other Income - Never adds to sales revenue)
CREATE OR REPLACE FUNCTION public.rpc_record_wallet_income(
  p_idempotency_key TEXT,
  p_tx_id UUID,
  p_wallet_id UUID,
  p_transaction_type TEXT,
  p_amount NUMERIC(14,2),
  p_transaction_date TIMESTAMPTZ,
  p_description TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal harus lebih dari 0'; END IF;
  IF p_transaction_type NOT IN ('capital_in','loan_in','other_income') THEN
    RAISE EXCEPTION 'Tipe pemasukan tidak valid';
  END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'tx_id', v_existing); END IF;

  UPDATE public.wallets SET current_balance = current_balance + p_amount, updated_at = NOW()
  WHERE id = p_wallet_id AND owner_id = v_owner_id;

  INSERT INTO public.wallet_transactions (
    id, owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
  ) VALUES (
    p_tx_id, v_owner_id, p_wallet_id, p_transaction_type, 'in', 'manual_income', p_tx_id, p_amount, p_transaction_date, COALESCE(p_description, '')
  );

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'record_wallet_income', p_tx_id);

  RETURN jsonb_build_object('status', 'created', 'tx_id', p_tx_id);
END;
$$;

-- 6. WALLET TRANSFER ATOMIC (Internal Transfer - Zero Revenue/Expense)
CREATE OR REPLACE FUNCTION public.rpc_transfer_wallet(
  p_idempotency_key TEXT,
  p_transfer_id UUID,
  p_source_wallet_id UUID,
  p_destination_wallet_id UUID,
  p_amount NUMERIC(14,2),
  p_transfer_date TIMESTAMPTZ,
  p_notes TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_src_name TEXT;
  v_dst_name TEXT;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_source_wallet_id = p_destination_wallet_id THEN RAISE EXCEPTION 'Wallet asal dan tujuan harus berbeda'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal transfer harus lebih dari 0'; END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'transfer_id', v_existing); END IF;

  SELECT name INTO v_src_name FROM public.wallets WHERE id = p_source_wallet_id AND owner_id = v_owner_id FOR UPDATE;
  SELECT name INTO v_dst_name FROM public.wallets WHERE id = p_destination_wallet_id AND owner_id = v_owner_id FOR UPDATE;
  IF v_src_name IS NULL OR v_dst_name IS NULL THEN RAISE EXCEPTION 'Wallet tidak ditemukan'; END IF;

  INSERT INTO public.wallet_transfers (
    id, owner_id, source_wallet_id, destination_wallet_id, amount, transfer_date, notes
  ) VALUES (
    p_transfer_id, v_owner_id, p_source_wallet_id, p_destination_wallet_id, p_amount, p_transfer_date, COALESCE(p_notes, '')
  );

  UPDATE public.wallets SET current_balance = current_balance - p_amount, updated_at = NOW() WHERE id = p_source_wallet_id;
  UPDATE public.wallets SET current_balance = current_balance + p_amount, updated_at = NOW() WHERE id = p_destination_wallet_id;

  INSERT INTO public.wallet_transactions (
    owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
  ) VALUES
  (v_owner_id, p_source_wallet_id, 'transfer_out', 'out', 'transfer', p_transfer_id, p_amount, p_transfer_date, 'Transfer ke ' || v_dst_name),
  (v_owner_id, p_destination_wallet_id, 'transfer_in', 'in', 'transfer', p_transfer_id, p_amount, p_transfer_date, 'Transfer dari ' || v_src_name);

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'transfer_wallet', p_transfer_id);

  RETURN jsonb_build_object('status', 'transferred', 'transfer_id', p_transfer_id);
END;
$$;

-- 7. CASH RECONCILIATION (Tutup Kas)
CREATE OR REPLACE FUNCTION public.rpc_cash_reconciliation(
  p_idempotency_key TEXT,
  p_reconciliation_id UUID,
  p_wallet_id UUID,
  p_actual_balance NUMERIC(14,2),
  p_notes TEXT,
  p_checked_at TIMESTAMPTZ,
  p_apply_adjustment BOOLEAN DEFAULT FALSE
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_app_balance NUMERIC(14,2);
  v_diff NUMERIC(14,2);
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'reconciliation_id', v_existing); END IF;

  SELECT current_balance INTO v_app_balance FROM public.wallets WHERE id = p_wallet_id AND owner_id = v_owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet tidak ditemukan'; END IF;

  v_diff := p_actual_balance - v_app_balance;

  INSERT INTO public.cash_reconciliations (
    id, owner_id, wallet_id, app_balance, actual_balance, difference, notes, checked_at
  ) VALUES (
    p_reconciliation_id, v_owner_id, p_wallet_id, v_app_balance, p_actual_balance, v_diff, COALESCE(p_notes, ''), p_checked_at
  );

  IF p_apply_adjustment AND v_diff <> 0 THEN
    UPDATE public.wallets SET current_balance = p_actual_balance, updated_at = NOW() WHERE id = p_wallet_id;
    INSERT INTO public.wallet_transactions (
      owner_id, wallet_id, transaction_type, direction, reference_type, reference_id, amount, transaction_date, description
    ) VALUES (
      v_owner_id, p_wallet_id, 'reconciliation_adjustment',
      CASE WHEN v_diff > 0 THEN 'in' ELSE 'out' END,
      'reconciliation', p_reconciliation_id, ABS(v_diff), p_checked_at,
      'Penyesuaian tutup kas: ' || COALESCE(p_notes, '')
    );
  END IF;

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'cash_reconciliation', p_reconciliation_id);

  RETURN jsonb_build_object('status', 'reconciled', 'difference', v_diff);
END;
$$;

-- 8. INVENTORY ADJUSTMENT ATOMIC
CREATE OR REPLACE FUNCTION public.rpc_adjust_inventory(
  p_idempotency_key TEXT,
  p_inventory_id UUID,
  p_movement_type TEXT,
  p_delta INTEGER,
  p_notes TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_inv RECORD;
  v_new_qty INTEGER;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF COALESCE(TRIM(p_notes), '') = '' THEN RAISE EXCEPTION 'Catatan alasan penyesuaian stok wajib diisi'; END IF;

  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'inventory_id', v_existing); END IF;

  SELECT * INTO v_inv FROM public.inventory WHERE id = p_inventory_id AND owner_id = v_owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Data stok tidak ditemukan'; END IF;

  v_new_qty := v_inv.current_quantity + p_delta;
  IF v_new_qty < 0 THEN RAISE EXCEPTION 'Stok akhir tidak boleh negatif'; END IF;

  UPDATE public.inventory SET current_quantity = v_new_qty, updated_at = NOW() WHERE id = p_inventory_id;
  INSERT INTO public.inventory_movements (owner_id, inventory_id, movement_type, quantity, reference_type, notes)
  VALUES (v_owner_id, p_inventory_id, p_movement_type, p_delta, 'adjustment', p_notes);

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'adjust_inventory', p_inventory_id);

  RETURN jsonb_build_object('status', 'adjusted', 'current_quantity', v_new_qty);
END;
$$;

-- 9. EDIT SALE ATOMIC (Adjusts total, receivable, inventory delta & audit log)
CREATE OR REPLACE FUNCTION public.rpc_edit_sale(
  p_idempotency_key TEXT,
  p_sale_id UUID,
  p_customer_id UUID,
  p_transaction_date TIMESTAMPTZ,
  p_discount NUMERIC(14,2),
  p_due_date DATE,
  p_notes TEXT,
  p_items JSONB,
  p_deduct_filled BOOLEAN
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_existing UUID;
  v_sale RECORD;
  v_old_qty INTEGER := 0;
  v_new_qty INTEGER := 0;
  v_qty_delta INTEGER := 0;
  v_subtotal NUMERIC(14,2) := 0;
  v_new_total NUMERIC(14,2);
  v_new_outstanding NUMERIC(14,2);
  v_item JSONB;
  v_rec RECORD;
  v_filled_inv_id UUID;
BEGIN
  IF v_owner_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT result_id INTO v_existing FROM public.idempotency_keys
  WHERE owner_id = v_owner_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('status', 'duplicate', 'sale_id', v_existing); END IF;

  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id AND owner_id = v_owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;
  IF v_sale.status = 'void' THEN RAISE EXCEPTION 'Transaksi yang dibatalkan tidak bisa diubah'; END IF;

  SELECT COALESCE(SUM(quantity), 0) INTO v_old_qty FROM public.sale_items WHERE sale_id = p_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_subtotal := v_subtotal + ((v_item->>'quantity')::INTEGER * (v_item->>'unit_price')::NUMERIC(14,2));
    v_new_qty := v_new_qty + (v_item->>'quantity')::INTEGER;
  END LOOP;

  IF v_new_qty <= 0 THEN RAISE EXCEPTION 'Jumlah galon harus lebih dari 0'; END IF;
  IF p_discount < 0 OR p_discount > v_subtotal THEN RAISE EXCEPTION 'Diskon tidak valid'; END IF;

  v_new_total := v_subtotal - p_discount;
  IF v_new_total < v_sale.paid_amount THEN
    RAISE EXCEPTION 'Total baru tidak boleh lebih kecil dari jumlah yang sudah dibayar';
  END IF;

  v_new_outstanding := v_new_total - v_sale.paid_amount;
  IF v_new_outstanding > 0 AND p_customer_id IS NULL THEN
    RAISE EXCEPTION 'Transaksi dengan sisa piutang wajib memiliki pelanggan';
  END IF;

  UPDATE public.sales
  SET customer_id = p_customer_id,
      transaction_date = p_transaction_date,
      subtotal = v_subtotal,
      discount = p_discount,
      total_amount = v_new_total,
      notes = COALESCE(p_notes, ''),
      updated_at = NOW()
  WHERE id = p_sale_id;

  DELETE FROM public.sale_items WHERE sale_id = p_sale_id;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO public.sale_items (owner_id, sale_id, product_id, product_name, quantity, unit_price, subtotal)
    VALUES (
      v_owner_id, p_sale_id, NULLIF(v_item->>'product_id','')::UUID, v_item->>'product_name',
      (v_item->>'quantity')::INTEGER, (v_item->>'unit_price')::NUMERIC(14,2),
      (v_item->>'quantity')::INTEGER * (v_item->>'unit_price')::NUMERIC(14,2)
    );
  END LOOP;

  SELECT * INTO v_rec FROM public.receivables WHERE sale_id = p_sale_id FOR UPDATE;
  IF FOUND THEN
    UPDATE public.receivables
    SET customer_id = COALESCE(p_customer_id, v_rec.customer_id),
        total_amount = v_new_total,
        outstanding_amount = v_new_outstanding,
        due_date = p_due_date,
        status = CASE
          WHEN v_new_outstanding = 0 THEN 'paid'
          WHEN p_due_date IS NOT NULL AND p_due_date < (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE THEN 'overdue'
          WHEN v_sale.paid_amount > 0 THEN 'partially_paid'
          ELSE 'unpaid'
        END,
        reminder_enabled = CASE WHEN v_new_outstanding = 0 THEN FALSE ELSE v_rec.reminder_enabled END,
        updated_at = NOW()
    WHERE id = v_rec.id;
  ELSIF v_new_outstanding > 0 THEN
    INSERT INTO public.receivables (owner_id, sale_id, customer_id, total_amount, paid_amount, outstanding_amount, due_date, reminder_enabled, status)
    VALUES (
      v_owner_id, p_sale_id, p_customer_id, v_new_total, v_sale.paid_amount, v_new_outstanding, p_due_date, TRUE,
      CASE WHEN v_sale.paid_amount > 0 THEN 'partially_paid' ELSE 'unpaid' END
    );
  END IF;

  v_qty_delta := v_new_qty - v_old_qty;
  IF p_deduct_filled AND v_qty_delta <> 0 THEN
    SELECT id INTO v_filled_inv_id FROM public.inventory WHERE owner_id = v_owner_id AND item_type = 'filled_gallon' FOR UPDATE;
    IF FOUND THEN
      UPDATE public.inventory SET current_quantity = GREATEST(0, current_quantity - v_qty_delta), updated_at = NOW()
      WHERE id = v_filled_inv_id;
      INSERT INTO public.inventory_movements (owner_id, inventory_id, movement_type, quantity, reference_type, reference_id, notes)
      VALUES (v_owner_id, v_filled_inv_id, 'correction', -v_qty_delta, 'sale_edit', p_sale_id, 'Penyesuaian edit transaksi ' || v_sale.invoice_number);
    END IF;
  END IF;

  INSERT INTO public.audit_logs (owner_id, entity_type, entity_id, action, old_data, new_data)
  VALUES (v_owner_id, 'sale', p_sale_id, 'edit', to_jsonb(v_sale), jsonb_build_object('total', v_new_total, 'qty', v_new_qty));

  INSERT INTO public.idempotency_keys (owner_id, idempotency_key, operation_type, result_id)
  VALUES (v_owner_id, p_idempotency_key, 'edit_sale', p_sale_id);

  RETURN jsonb_build_object('status', 'edited', 'sale_id', p_sale_id);
END;
$$;
