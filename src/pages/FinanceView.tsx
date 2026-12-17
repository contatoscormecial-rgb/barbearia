import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import {
  createSafeId,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  addDaysToDateStr,
  formatCurrencyBRL,
  formatDateBR,
  getTodayDateStr,
} from '../lib/scheduling';
import {
  PAYMENT_METHOD_LABELS,
  type Transaction,
  type TransactionPaymentMethod,
} from '../types/domain';

export function FinanceView() {
  const { isAdmin, profile } = useAuth();
  const { transactions, cashClosings, barbers } = useShopData();

  const today = getTodayDateStr();
  const weekStart = addDaysToDateStr(today, -6);
  const monthPrefix = today.slice(0, 7);

  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState('Insumos');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<TransactionPaymentMethod>('pix');
  const [txDate, setTxDate] = useState(today);
  const [savingTx, setSavingTx] = useState(false);

  const [closingDate, setClosingDate] = useState(today);
  const [closingNotes, setClosingNotes] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredTxs = useMemo(() => {
    return transactions.filter((t) => {
      if (period === 'today') return t.date === today;
      if (period === 'week') return t.date >= weekStart && t.date <= today;
      if (period === 'month') return t.date.startsWith(monthPrefix);
      return true;
    });
  }, [transactions, period, today, weekStart, monthPrefix]);

  const summary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    let commissions = 0;
    let pix = 0;
    let card = 0;
    let cash = 0;

    for (const t of filteredTxs) {
      if (t.type === 'income') {
        income += t.amount;
        commissions += t.commissionAmount || 0;
        if (t.paymentMethod === 'pix') pix += t.amount;
        else if (t.paymentMethod === 'card') card += t.amount;
        else cash += t.amount;
      } else {
        expenses += t.amount;
      }
    }

    return {
      income,
      expenses,
      commissions,
      net: income - expenses - commissions,
      pix,
      card,
      cash,
    };
  }, [filteredTxs]);

  const barberBreakdown = useMemo(() => {
    return barbers.map((b) => {
      const bTxs = filteredTxs.filter(
        (t) => t.type === 'income' && t.barberId === b.id,
      );
      const gross = bTxs.reduce((acc, t) => acc + t.amount, 0);
      const commTotal = bTxs.reduce((acc, t) => acc + (t.commissionAmount || 0), 0);
      const commPending = bTxs
        .filter((t) => !t.commissionPaid)
        .reduce((acc, t) => acc + (t.commissionAmount || 0), 0);
      return {
        id: b.id,
        name: b.name,
        count: bTxs.length,
        gross,
        commTotal,
        commPending,
      };
    });
  }, [barbers, filteredTxs]);

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amount < 0) return;
    setSavingTx(true);
    const id = createSafeId('tx');
    const now = serverTimestamp();

    try {
      await setDoc(doc(db, 'transactions', id), {
        id,
        type: txType,
        category: category.trim().slice(0, 80) || 'Geral',
        description: description.trim().slice(0, 200),
        amount: Number(amount) || 0,
        paymentMethod,
        date: txDate,
        createdBy: profile?.uid || '',
        createdAt: now,
        updatedAt: now,
      });
      setTxModalOpen(false);
      setDescription('');
      setAmount(0);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `transactions/${id}`);
    } finally {
      setSavingTx(false);
    }
  };

  const handleToggleCommissionPaid = async (tx: Transaction) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'transactions', tx.id), {
        commissionPaid: !tx.commissionPaid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
    }
  };

  const handleDeleteTx = async (tx: Transaction) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'transactions', tx.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `transactions/${tx.id}`);
    }
  };

  const handleDailyClosing = async () => {
    if (!isAdmin || !profile) return;
    setClosingBusy(true);
    const dayTxs = transactions.filter((t) => t.date === closingDate);
    let totalIncome = 0;
    let totalExpenses = 0;
    let totalCommissions = 0;
    let cashTotal = 0;
    let pixTotal = 0;
    let cardTotal = 0;

    for (const t of dayTxs) {
      if (t.type === 'income') {
        totalIncome += t.amount;
        totalCommissions += t.commissionAmount || 0;
        if (t.paymentMethod === 'cash') cashTotal += t.amount;
        else if (t.paymentMethod === 'pix') pixTotal += t.amount;
        else cardTotal += t.amount;
      } else {
        totalExpenses += t.amount;
      }
    }

    const closingId = `close_${closingDate.replace(/-/g, '')}`;
    try {
      await setDoc(doc(db, 'cashClosings', closingId), {
        id: closingId,
        date: closingDate,
        totalIncome,
        totalExpenses,
        totalCommissions,
        netBalance: totalIncome - totalExpenses - totalCommissions,
        cashTotal,
        pixTotal,
        cardTotal,
        notes: closingNotes.trim().slice(0, 500),
        closedBy: profile.uid,
        createdAt: serverTimestamp(),
      });
      setFeedback(`Caixa de ${formatDateBR(closingDate)} fechado e salvo.`);
      setClosingNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cashClosings/${closingId}`);
    } finally {
      setClosingBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = 'Data,Tipo,Categoria,Descricao,Forma,Valor,Barbeiro,Comissao\n';
    const rows = filteredTxs
      .map((t) =>
        [
          t.date,
          t.type === 'income' ? 'Receita' : 'Despesa',
          `"${t.category}"`,
          `"${t.description.replace(/"/g, '""')}"`,
          PAYMENT_METHOD_LABELS[t.paymentMethod],
          t.amount.toFixed(2),
          `"${t.barberName || ''}"`,
          (t.commissionAmount || 0).toFixed(2),
        ].join(','),
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro-barbearia-uchoa-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-[#141418] p-1 rounded-lg border border-zinc-800 w-fit">
          {(
            [
              { id: 'today', label: 'Hoje' },
              { id: 'week', label: '7 dias' },
              { id: 'month', label: 'Mês' },
              { id: 'all', label: 'Tudo' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                period === p.id
                  ? 'bg-[#D4AF37] text-[#0B0B0D] font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Lançar Receita / Despesa
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-lg bg-emerald-950/40 border border-emerald-800/50 text-xs text-emerald-200 flex justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-400 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-2">
          <span className="text-xs text-zinc-400">Faturamento Bruto</span>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#E5C158]">
            {formatCurrencyBRL(summary.income)}
          </div>
          <p className="text-[11px] font-mono text-zinc-500">
            Pix {formatCurrencyBRL(summary.pix)} · Cartão {formatCurrencyBRL(summary.card)} · Dinheiro{' '}
            {formatCurrencyBRL(summary.cash)}
          </p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-2">
          <span className="text-xs text-zinc-400">Comissões</span>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-100">
            {formatCurrencyBRL(summary.commissions)}
          </div>
          <p className="text-[11px] text-zinc-500">Calculadas sobre atendimentos pagos</p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-2">
          <span className="text-xs text-zinc-400">Despesas</span>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-400">
            {formatCurrencyBRL(summary.expenses)}
          </div>
          <p className="text-[11px] text-zinc-500">Custos fixos e operacionais</p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-2">
          <span className="text-xs text-zinc-400">Resultado Líquido</span>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
            {formatCurrencyBRL(summary.net)}
          </div>
          <p className="text-[11px] text-zinc-500">Receita − Despesas − Comissões</p>
        </div>
      </div>

      {/* Barber Commission Breakdown & Daily Closing */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-800/80">
            <h3 className="text-sm font-semibold font-display">
              Faturamento e Comissões por Barbeiro
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Profissional</th>
                  <th className="py-3 px-4 font-medium text-right">Atend.</th>
                  <th className="py-3 px-4 font-medium text-right">Faturamento</th>
                  <th className="py-3 px-4 font-medium text-right">Comissão Total</th>
                  <th className="py-3 px-4 font-medium text-right">A Pagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {barberBreakdown.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-medium text-zinc-100">{b.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-300">
                      {b.count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-200">
                      {formatCurrencyBRL(b.gross)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E5C158]">
                      {formatCurrencyBRL(b.commTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-400">
                      {formatCurrencyBRL(b.commPending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Daily Cash Closing */}
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-semibold font-display">
              Fechamento Diário de Caixa
            </h3>
          </div>

          {isAdmin ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Data do caixa</label>
                <input
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Observações</label>
                <input
                  type="text"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Conferência de gaveta e maquininha..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
              <button
                type="button"
                disabled={closingBusy}
                onClick={handleDailyClosing}
                className="w-full py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
              >
                {closingBusy ? 'Fechando...' : 'Registrar Fechamento'}
              </button>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              Apenas administradores podem fechar o caixa diário.
            </p>
          )}

          {cashClosings.length > 0 && (
            <div className="pt-3 border-t border-zinc-800 space-y-2">
              <p className="text-xs font-medium text-zinc-400">Últimos fechamentos</p>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {cashClosings.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs flex justify-between"
                  >
                    <span className="font-mono text-zinc-300">{formatDateBR(c.date)}</span>
                    <span className="font-mono font-semibold text-emerald-400">
                      {formatCurrencyBRL(c.netBalance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transactions Ledger */}
      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-800/80">
          <h3 className="text-sm font-semibold font-display">
            Movimentações Financeiras ({filteredTxs.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-3 px-4 font-medium">Data</th>
                <th className="py-3 px-4 font-medium">Descrição</th>
                <th className="py-3 px-4 font-medium">Categoria</th>
                <th className="py-3 px-4 font-medium">Pagamento</th>
                <th className="py-3 px-4 font-medium text-right">Valor</th>
                <th className="py-3 px-4 font-medium text-right">Comissão</th>
                {isAdmin && <th className="py-3 px-4 font-medium text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {filteredTxs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-500">
                    Nenhuma movimentação neste período.
                  </td>
                </tr>
              ) : (
                filteredTxs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-900/40">
                    <td className="py-3 px-4 font-mono text-zinc-400 whitespace-nowrap">
                      {formatDateBR(tx.date)}
                    </td>
                    <td className="py-3 px-4 text-zinc-100 font-medium">
                      {tx.description}
                    </td>
                    <td className="py-3 px-4 text-zinc-400">{tx.category}</td>
                    <td className="py-3 px-4 text-zinc-300">
                      {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'} {formatCurrencyBRL(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-300">
                      {tx.commissionAmount ? (
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => handleToggleCommissionPaid(tx)}
                          className={`inline-flex items-center gap-1 cursor-pointer ${
                            tx.commissionPaid ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {formatCurrencyBRL(tx.commissionAmount)}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTx(tx)}
                          className="text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#141418] border border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display">Novo Lançamento</h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTx} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTxType('income');
                    setCategory('Venda / Serviço');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    txType === 'income'
                      ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                      : 'bg-[#0B0B0D] border-zinc-800 text-zinc-400'
                  }`}
                >
                  Receita
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    setTxType('expense');
                    setCategory('Insumos');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                    txType === 'expense'
                      ? 'bg-rose-950/60 border-rose-600 text-rose-300'
                      : 'bg-[#0B0B0D] border-zinc-800 text-zinc-400'
                  }`}
                >
                  Despesa
                </button>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Compra de lâminas, Pomada modeladora..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Categoria</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Forma</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as TransactionPaymentMethod)
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  >
                    <option value="pix">Pix</option>
                    <option value="card">Cartão</option>
                    <option value="cash">Dinheiro</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTx}
                  className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold cursor-pointer"
                >
                  {savingTx ? 'Salvando...' : 'Salvar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
