import { db } from '../data/dexieDb';
import { reconstructWalletBalance } from '../domain/finance';
import type { CashReconciliation, Wallet, WalletTransaction, WalletTransfer, WalletType } from '../domain/types';
import { walletIncomeSchema, walletTransferSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

export async function createWallet(
  ownerId: string,
  input: { name: string; type: WalletType; initial_balance: number },
): Promise<Wallet> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error('Nama wallet minimal 2 karakter.');
  const initialBalance = toRupiahInt(input.initial_balance);
  const now = new Date().toISOString();
  const wallet: Wallet = {
    id: generateUUID(),
    owner_id: ownerId,
    name,
    type: input.type,
    initial_balance: initialBalance,
    current_balance: initialBalance,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  await db.wallets.put(wallet);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_wallet',
    entityType: 'wallet',
    entityId: wallet.id,
    payload: wallet as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return wallet;
}

export async function updateWallet(
  ownerId: string,
  walletId: string,
  updates: { name?: string; type?: WalletType; is_active?: boolean },
): Promise<Wallet> {
  const existing = await db.wallets.get(walletId);
  if (!existing || existing.owner_id !== ownerId) {
    throw new Error('Wallet tidak ditemukan.');
  }
  const updated: Wallet = {
    ...existing,
    name: updates.name ? updates.name.trim() : existing.name,
    type: updates.type ?? existing.type,
    is_active: updates.is_active !== undefined ? updates.is_active : existing.is_active,
    updated_at: new Date().toISOString(),
  };
  await db.wallets.put(updated);
  await syncEngine.enqueue({
    ownerId,
    operationType: 'upsert_wallet',
    entityType: 'wallet',
    entityId: updated.id,
    payload: updated as unknown as Record<string, unknown>,
  });
  await syncEngine.notifyListeners();
  void syncEngine.flushQueue();
  return updated;
}

/**
 * Pemasukan non-penjualan / non-piutang (Modal awal, Tambahan modal, Pinjaman, Pendapatan lain).
 * TIDAK menambah omzet penjualan!
 */
export async function recordWalletIncome(
  ownerId: string,
  rawInput: {
    wallet_id: string;
    transaction_type: 'capital_in' | 'loan_in' | 'other_income';
    amount: number;
    transaction_date: string;
    description: string;
    idempotency_key?: string;
  },
): Promise<WalletTransaction> {
  const parsed = walletIncomeSchema.parse({
    ...rawInput,
    amount: toRupiahInt(rawInput.amount),
  });
  const idempotencyKey = rawInput.idempotency_key ?? generateUUID();
  const now = new Date().toISOString();
  const txId = generateUUID();

  const tx: WalletTransaction = {
    id: txId,
    owner_id: ownerId,
    wallet_id: parsed.wallet_id,
    transaction_type: parsed.transaction_type,
    direction: 'in',
    reference_type: 'manual_income',
    reference_id: txId,
    amount: parsed.amount,
    transaction_date: parsed.transaction_date,
    description: parsed.description,
    created_at: now,
  };

  await db.transaction(
    'rw',
    [db.wallets, db.wallet_transactions, db.audit_logs, db.sync_queue],
    async () => {
      const wallet = await db.wallets.get(parsed.wallet_id);
      if (!wallet || wallet.owner_id !== ownerId || !wallet.is_active) {
        throw new Error('Wallet tujuan tidak ditemukan atau nonaktif.');
      }

      await db.wallets.update(wallet.id, {
        current_balance: toRupiahInt(wallet.current_balance) + parsed.amount,
        updated_at: now,
      });
      await db.wallet_transactions.put(tx);
      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'wallet_transaction',
        entity_id: txId,
        action: parsed.transaction_type,
        old_data: null,
        new_data: { wallet_id: wallet.id, amount: parsed.amount, description: parsed.description },
        created_at: now,
      });
      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: idempotencyKey,
        operation_type: 'record_wallet_income',
        entity_type: 'wallet_transaction',
        entity_id: txId,
        payload: {
          tx_id: txId,
          wallet_id: parsed.wallet_id,
          transaction_type: parsed.transaction_type,
          amount: parsed.amount,
          transaction_date: parsed.transaction_date,
          description: parsed.description,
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
  return tx;
}

/**
 * Transfer internal antar-wallet. Total saldo seluruh wallet tetap sama,
 * dan TIDAK dihitung sebagai pemasukan maupun pengeluaran usaha.
 */
export async function transferWallet(
  ownerId: string,
  rawInput: {
    source_wallet_id: string;
    destination_wallet_id: string;
    amount: number;
    transfer_date: string;
    notes?: string;
    confirm_overdraft?: boolean;
    idempotency_key?: string;
  },
): Promise<WalletTransfer> {
  const parsed = walletTransferSchema.parse({
    ...rawInput,
    amount: toRupiahInt(rawInput.amount),
  });
  const idempotencyKey = rawInput.idempotency_key ?? generateUUID();
  const now = new Date().toISOString();
  const transferId = generateUUID();

  const transfer: WalletTransfer = {
    id: transferId,
    owner_id: ownerId,
    source_wallet_id: parsed.source_wallet_id,
    destination_wallet_id: parsed.destination_wallet_id,
    amount: parsed.amount,
    transfer_date: parsed.transfer_date,
    notes: parsed.notes ?? '',
    created_at: now,
  };

  await db.transaction(
    'rw',
    [db.wallets, db.wallet_transfers, db.wallet_transactions, db.audit_logs, db.sync_queue],
    async () => {
      const src = await db.wallets.get(parsed.source_wallet_id);
      const dst = await db.wallets.get(parsed.destination_wallet_id);
      if (!src || src.owner_id !== ownerId || !dst || dst.owner_id !== ownerId) {
        throw new Error('Wallet asal atau tujuan tidak ditemukan.');
      }
      if (!parsed.confirm_overdraft && toRupiahInt(src.current_balance) < parsed.amount) {
        throw new Error(
          `Saldo ${src.name} (${src.current_balance}) lebih kecil dari nominal transfer (${parsed.amount}). Konfirmasi terlebih dahulu jika tetap ingin transfer.`,
        );
      }

      await db.wallet_transfers.put(transfer);
      await db.wallets.update(src.id, {
        current_balance: toRupiahInt(src.current_balance) - parsed.amount,
        updated_at: now,
      });
      await db.wallets.update(dst.id, {
        current_balance: toRupiahInt(dst.current_balance) + parsed.amount,
        updated_at: now,
      });

      await db.wallet_transactions.bulkPut([
        {
          id: generateUUID(),
          owner_id: ownerId,
          wallet_id: src.id,
          transaction_type: 'transfer_out',
          direction: 'out',
          reference_type: 'transfer',
          reference_id: transferId,
          amount: parsed.amount,
          transaction_date: parsed.transfer_date,
          description: `Transfer ke ${dst.name}${parsed.notes ? ` (${parsed.notes})` : ''}`,
          created_at: now,
        },
        {
          id: generateUUID(),
          owner_id: ownerId,
          wallet_id: dst.id,
          transaction_type: 'transfer_in',
          direction: 'in',
          reference_type: 'transfer',
          reference_id: transferId,
          amount: parsed.amount,
          transaction_date: parsed.transfer_date,
          description: `Transfer dari ${src.name}${parsed.notes ? ` (${parsed.notes})` : ''}`,
          created_at: now,
        },
      ]);

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'wallet_transfer',
        entity_id: transferId,
        action: 'transfer',
        old_data: null,
        new_data: {
          from: src.name,
          to: dst.name,
          amount: parsed.amount,
        },
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: idempotencyKey,
        operation_type: 'transfer_wallet',
        entity_type: 'wallet_transfer',
        entity_id: transferId,
        payload: {
          transfer_id: transferId,
          source_wallet_id: parsed.source_wallet_id,
          destination_wallet_id: parsed.destination_wallet_id,
          amount: parsed.amount,
          transfer_date: parsed.transfer_date,
          notes: parsed.notes ?? '',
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
  return transfer;
}

export async function recordCashReconciliation(
  ownerId: string,
  input: {
    wallet_id: string;
    actual_balance: number;
    notes: string;
    checked_at: string;
    apply_adjustment: boolean;
  },
): Promise<CashReconciliation> {
  const actualBalance = toRupiahInt(input.actual_balance);
  const now = new Date().toISOString();
  const recId = generateUUID();
  let created!: CashReconciliation;

  await db.transaction(
    'rw',
    [db.wallets, db.cash_reconciliations, db.wallet_transactions, db.audit_logs, db.sync_queue],
    async () => {
      const wallet = await db.wallets.get(input.wallet_id);
      if (!wallet || wallet.owner_id !== ownerId) {
        throw new Error('Wallet tidak ditemukan.');
      }
      const appBalance = toRupiahInt(wallet.current_balance);
      const difference = actualBalance - appBalance;

      created = {
        id: recId,
        owner_id: ownerId,
        wallet_id: wallet.id,
        app_balance: appBalance,
        actual_balance: actualBalance,
        difference,
        notes: input.notes.trim(),
        checked_at: input.checked_at,
        created_at: now,
      };
      await db.cash_reconciliations.put(created);

      if (input.apply_adjustment && difference !== 0) {
        await db.wallets.update(wallet.id, {
          current_balance: actualBalance,
          updated_at: now,
        });
        await db.wallet_transactions.put({
          id: generateUUID(),
          owner_id: ownerId,
          wallet_id: wallet.id,
          transaction_type: 'reconciliation_adjustment',
          direction: difference > 0 ? 'in' : 'out',
          reference_type: 'reconciliation',
          reference_id: recId,
          amount: Math.abs(difference),
          transaction_date: input.checked_at,
          description: `Penyesuaian tutup kas: ${input.notes || 'Selisih fisik'}`,
          created_at: now,
        });
      }

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'cash_reconciliation',
        entity_id: recId,
        action: 'reconcile',
        old_data: { app_balance: appBalance },
        new_data: { actual_balance: actualBalance, difference, adjusted: input.apply_adjustment },
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: generateUUID(),
        operation_type: 'cash_reconciliation',
        entity_type: 'cash_reconciliation',
        entity_id: recId,
        payload: {
          reconciliation_id: recId,
          wallet_id: wallet.id,
          actual_balance: actualBalance,
          notes: input.notes.trim(),
          checked_at: input.checked_at,
          apply_adjustment: input.apply_adjustment,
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
  return created;
}

export async function verifyWalletLedgerIntegrity(
  walletId: string,
): Promise<{ expected: number; recorded: number; matches: boolean }> {
  const wallet = await db.wallets.get(walletId);
  if (!wallet) throw new Error('Wallet tidak ditemukan.');
  const txs = await db.wallet_transactions.where('wallet_id').equals(walletId).toArray();
  const expected = reconstructWalletBalance(wallet, txs);
  const recorded = toRupiahInt(wallet.current_balance);
  return { expected, recorded, matches: expected === recorded };
}
