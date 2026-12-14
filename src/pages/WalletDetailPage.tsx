import { ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { db } from '../data/dexieDb';
import { formatDateTimeWIB } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { verifyWalletLedgerIntegrity } from '../services/walletService';

export const WalletDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [ledgerCheck, setLedgerCheck] = useState<{ expected: number; recorded: number; matches: boolean } | null>(null);

  const data = useLiveQuery(async () => {
    if (!id) return null;
    const wallet = await db.wallets.get(id);
    if (!wallet) return null;
    const txs = await db.wallet_transactions.where('wallet_id').equals(id).toArray();
    return {
      wallet,
      txs: txs.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)),
    };
  }, [id]);

  useEffect(() => {
    if (id) {
      void verifyWalletLedgerIntegrity(id).then(setLedgerCheck).catch(() => null);
    }
  }, [id, data?.txs.length]);

  if (!data) {
    return (
      <AppShell title="Detail Wallet" showBack backTo="/wallets">
        <Card>
          <p className="text-sm text-[#5B6B68]">Wallet tidak ditemukan...</p>
        </Card>
      </AppShell>
    );
  }

  const { wallet, txs } = data;

  return (
    <AppShell title={wallet.name} subtitle={`Saldo awal: ${formatIDR(wallet.initial_balance)}`} showBack backTo="/wallets">
      <div className="space-y-4">
        <Card className="space-y-3 bg-[#176B61] text-white">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium opacity-85">Saldo Saat Ini</p>
            <Badge variant="teal" className="bg-white/20 text-white">
              {wallet.type.toUpperCase()}
            </Badge>
          </div>
          <p className="tabular-nums text-3xl font-extrabold">{formatIDR(wallet.current_balance)}</p>
          {ledgerCheck && (
            <div className="flex items-center gap-1.5 text-xs opacity-90">
              <ShieldCheck className="h-4 w-4" />
              {ledgerCheck.matches
                ? `Terverifikasi: saldo cocok dengan ledger (${formatIDR(ledgerCheck.expected)})`
                : `Perbedaan ledger terdeteksi: ${formatIDR(ledgerCheck.expected)}`}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-3 gap-2">
          <Link to="/wallets/income">
            <Button variant="secondary" fullWidth size="sm">
              + Masuk
            </Button>
          </Link>
          <Link to="/expenses/new">
            <Button variant="outline" fullWidth size="sm">
              - Keluar
            </Button>
          </Link>
          <Link to="/wallets/reconcile">
            <Button variant="outline" fullWidth size="sm">
              Tutup Kas
            </Button>
          </Link>
        </div>

        <Card className="divide-y divide-[#EEF2F1] p-0">
          <div className="px-4 py-3">
            <h2 className="text-sm font-bold text-[#202B29]">Riwayat Mutasi ({txs.length})</h2>
          </div>
          {txs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#5B6B68]">Belum ada mutasi pada wallet ini.</p>
          ) : (
            txs.map((tx) => {
              const isIn = tx.direction === 'in';
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#202B29]">{tx.description}</p>
                    <p className="text-[11px] text-[#5B6B68]">{formatDateTimeWIB(tx.transaction_date)}</p>
                  </div>
                  <span className={`tabular-nums shrink-0 text-sm font-extrabold ${isIn ? 'text-[#168A5B]' : 'text-[#C83A3A]'}`}>
                    {isIn ? '+' : '-'}
                    {formatIDR(tx.amount)}
                  </span>
                </div>
              );
            })
          )}
        </Card>
      </div>
    </AppShell>
  );
};
