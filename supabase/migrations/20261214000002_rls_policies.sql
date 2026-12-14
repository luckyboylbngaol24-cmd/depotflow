-- DepotFlow Row Level Security (Single-Owner Isolation & Ledger Protection)

DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'profiles','app_settings','customers','products','wallets',
    'sales','sale_items','payments','receivables','payment_allocations',
    'expense_categories','expenses','wallet_transactions','wallet_transfers',
    'cash_reconciliations','inventory','inventory_movements','delivery_orders',
    'notifications','notification_preferences','push_subscriptions',
    'sync_logs','audit_logs','idempotency_keys'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS owner_select ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY owner_select ON public.%I FOR SELECT USING (auth.uid() = owner_id);', tbl);
    EXECUTE format('DROP POLICY IF EXISTS owner_insert ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY owner_insert ON public.%I FOR INSERT WITH CHECK (auth.uid() = owner_id);', tbl);
    EXECUTE format('DROP POLICY IF EXISTS owner_update ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY owner_update ON public.%I FOR UPDATE USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);', tbl);
  END LOOP;
END $$;

-- Non-financial entities that allow owner deletion if needed
CREATE POLICY owner_delete_customers ON public.customers FOR DELETE USING (auth.uid() = owner_id);
CREATE POLICY owner_delete_push ON public.push_subscriptions FOR DELETE USING (auth.uid() = owner_id);
CREATE POLICY owner_delete_deliveries ON public.delivery_orders FOR DELETE USING (auth.uid() = owner_id);

-- Financial tables (sales, payments, receivables, expenses, wallet_transactions, wallet_transfers, audit_logs)
-- intentionally DO NOT have DELETE policies to enforce immutable audit & void/reversal rules.

-- Storage bucket for expense receipts
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS receipts_owner_select ON storage.objects;
CREATE POLICY receipts_owner_select ON storage.objects
  FOR SELECT USING (bucket_id = 'receipts' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS receipts_owner_insert ON storage.objects;
CREATE POLICY receipts_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'receipts' AND auth.uid()::text = (storage.foldername(name))[1]);
