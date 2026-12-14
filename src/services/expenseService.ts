import { db } from '../data/dexieDb';
import type { Expense, ExpenseCategory, ExpenseKind, WalletTransactionType } from '../domain/types';
import { expenseSchema } from '../domain/validators';
import { generateUUID } from '../lib/crypto';
import { toRupiahInt } from '../lib/format';
import { syncEngine } from '../sync/syncEngine';

/**
 * Mencatat pengeluaran atau pengambilan prive/cicilan pinjaman.
 * Langsung mengurangi saldo wallet secara atomik dengan tepat 1 catatan wallet_transactions
 * sehingga tidak pernah terjadi pencatatan ganda.
 */
export async function recordExpense(
  ownerId: string,
  rawInput: {
    category_id: string;
    wallet_id: string;
    amount: number;
    expense_date: string;
    description?: string;
    receipt_url?: string | null;
    idempotency_key?: string;
  },
): Promise<Expense> {
  const parsed = expenseSchema.parse({
    ...rawInput,
    amount: toRupiahInt(rawInput.amount),
  });
  const idempotencyKey = rawInput.idempotency_key ?? generateUUID();
  const existingIdem = await db.idempotency_records.get(idempotencyKey);
  if (existingIdem) {
    const existingExp = await db.expenses.get(existingIdem.result_id);
    if (existingExp) return existingExp;
  }

  const now = new Date().toISOString();
  const expenseId = generateUUID();

  const expense: Expense = {
    id: expenseId,
    owner_id: ownerId,
    category_id: parsed.category_id,
    wallet_id: parsed.wallet_id,
    amount: parsed.amount,
    expense_date: parsed.expense_date,
    description: parsed.description ?? '',
    receipt_url: parsed.receipt_url ?? null,
    status: 'valid',
    created_at: now,
  };

  await db.transaction(
    'rw',
    [
      db.expenses,
      db.expense_categories,
      db.wallets,
      db.wallet_transactions,
      db.audit_logs,
      db.sync_queue,
      db.idempotency_records,
    ],
    async () => {
      const cat = await db.expense_categories.get(parsed.category_id);
      if (!cat || cat.owner_id !== ownerId) {
        throw new Error('Kategori pengeluaran tidak ditemukan.');
      }
      const wallet = await db.wallets.get(parsed.wallet_id);
      if (!wallet || wallet.owner_id !== ownerId || !wallet.is_active) {
        throw new Error('Wallet sumber dana tidak ditemukan atau nonaktif.');
      }

      const txType: WalletTransactionType =
        cat.kind === 'equity'
          ? 'prive_out'
          : cat.kind === 'financing'
            ? 'loan_repayment'
            : 'expense';

      await db.expenses.put(expense);
      await db.wallets.update(wallet.id, {
        current_balance: toRupiahInt(wallet.current_balance) - parsed.amount,
        updated_at: now,
      });

      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: wallet.id,
        transaction_type: txType,
        direction: 'out',
        reference_type: 'expense',
        reference_id: expenseId,
        amount: parsed.amount,
        transaction_date: parsed.expense_date,
        description: `${cat.name}${parsed.description ? ` - ${parsed.description}` : ''}`,
        created_at: now,
      });

      await db.audit_logs.put({
        id: generateUUID(),
        owner_id: ownerId,
        entity_type: 'expense',
        entity_id: expenseId,
        action: 'create',
        old_data: null,
        new_data: { category: cat.name, kind: cat.kind, amount: parsed.amount },
        created_at: now,
      });

      await db.idempotency_records.put({
        idempotency_key: idempotencyKey,
        operation_type: 'record_expense',
        result_id: expenseId,
        created_at: now,
      });

      await db.sync_queue.put({
        id: generateUUID(),
        owner_id: ownerId,
        idempotency_key: idempotencyKey,
        operation_type: 'record_expense',
        entity_type: 'expense',
        entity_id: expenseId,
        payload: {
          expense_id: expenseId,
          category_id: parsed.category_id,
          wallet_id: parsed.wallet_id,
          amount: parsed.amount,
          expense_date: parsed.expense_date,
          description: parsed.description ?? '',
          receipt_url: parsed.receipt_url ?? null,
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
  void syncEngine.requestBackgroundSync();
  void syncEngine.flushQueue();
  return expense;
}

export async function voidExpense(ownerId: string, expenseId: string, reason: string): Promise<void> {
  if (reason.trim().length < 3) throw new Error('Alasan pembatalan wajib diisi.');
  const exp = await db.expenses.get(expenseId);
  if (!exp || exp.owner_id !== ownerId) throw new Error('Pengeluaran tidak ditemukan.');
  if (exp.status === 'void') throw new Error('Pengeluaran sudah dibatalkan.');

  const now = new Date().toISOString();
  await db.transaction('rw', [db.expenses, db.wallets, db.wallet_transactions, db.audit_logs], async () => {
    await db.expenses.update(expenseId, { status: 'void' });
    const wallet = await db.wallets.get(exp.wallet_id);
    if (wallet) {
      await db.wallets.update(wallet.id, {
        current_balance: toRupiahInt(wallet.current_balance) + toRupiahInt(exp.amount),
        updated_at: now,
      });
      await db.wallet_transactions.put({
        id: generateUUID(),
        owner_id: ownerId,
        wallet_id: wallet.id,
        transaction_type: 'expense_void_reversal',
        direction: 'in',
        reference_type: 'expense_void',
        reference_id: expenseId,
        amount: toRupiahInt(exp.amount),
        transaction_date: now,
        description: `Pembatalan pengeluaran: ${reason.trim()}`,
        created_at: now,
      });
    }
    await db.audit_logs.put({
      id: generateUUID(),
      owner_id: ownerId,
      entity_type: 'expense',
      entity_id: expenseId,
      action: 'void',
      old_data: { amount: exp.amount },
      new_data: { status: 'void', reason: reason.trim() },
      created_at: now,
    });
  });
}

export async function addExpenseCategory(
  ownerId: string,
  name: string,
  kind: ExpenseKind = 'operational',
): Promise<ExpenseCategory> {
  const clean = name.trim();
  if (clean.length < 2) throw new Error('Nama kategori minimal 2 karakter.');
  const cat: ExpenseCategory = {
    id: generateUUID(),
    owner_id: ownerId,
    name: clean,
    kind,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  await db.expense_categories.put(cat);
  return cat;
}

export async function toggleExpenseCategory(categoryId: string, isActive: boolean): Promise<void> {
  await db.expense_categories.update(categoryId, { is_active: isActive });
}
