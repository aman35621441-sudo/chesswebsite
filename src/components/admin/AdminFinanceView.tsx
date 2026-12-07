import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  IndianRupee,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  AdminFinanceOverviewResponse,
  ExpenseRecord,
  ManagedTournament,
  TransactionSummaryRow,
} from '../../types/ckc';

interface AdminFinanceViewProps {
  financeOverview: AdminFinanceOverviewResponse | null;
  tournaments: ManagedTournament[];
  openAddExpenseTrigger?: number;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

type FinanceSubTab = 'transactions' | 'expenses' | 'income' | 'reports';

const EXPENSE_CATEGORIES = [
  'Venue & Hall',
  'Equipment & Clocks',
  'Arbiters & Staff',
  'Prize Payouts',
  'Printing & Stationery',
  'Marketing & Posters',
  'Hospitality',
  'Travel & Logistics',
  'Software & Hosting',
  'Other',
];

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csvRows = [
    headers.map((h) => `"${String(h).replaceAll('"', '""')}"`).join(','),
    ...rows.map((r) =>
      r.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')
    ),
  ];
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected receipt file.'));
    reader.readAsDataURL(file);
  });
}

export const AdminFinanceView: React.FC<AdminFinanceViewProps> = ({
  financeOverview,
  tournaments,
  openAddExpenseTrigger = 0,
  onRefresh,
  onToast,
  onError,
}) => {
  const [subTab, setSubTab] = useState<FinanceSubTab>('transactions');
  const [busy, setBusy] = useState(false);

  // Transaction filters
  const [txQuery, setTxQuery] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState('all');
  const [txGatewayFilter, setTxGatewayFilter] = useState('all');
  const [txTournamentFilter, setTxTournamentFilter] = useState('all');

  // Expense filters & modals
  const [expQuery, setExpQuery] = useState('');
  const [expCategoryFilter, setExpCategoryFilter] = useState('all');
  const [showArchivedExpenses, setShowArchivedExpenses] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    tournamentId: '',
    category: EXPENSE_CATEGORIES[0],
    amountInr: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    description: '',
    vendor: '',
    paymentMethod: 'UPI',
    paymentStatus: 'paid' as 'paid' | 'unpaid',
    receiptDataUrl: '',
  });

  // Income modal
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incomeForm, setIncomeForm] = useState({
    tournamentId: '',
    sourceType: 'sponsorship' as 'sponsorship' | 'academy' | 'other',
    payerName: '',
    amountInr: '',
    incomeDate: new Date().toISOString().slice(0, 10),
    referenceNote: '',
    paymentMethod: 'Bank Transfer',
    status: 'received' as 'received' | 'pending',
  });

  // Refund modal
  const [refundTargetTx, setRefundTargetTx] = useState<TransactionSummaryRow | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('');

  useEffect(() => {
    if (openAddExpenseTrigger > 0) {
      setSubTab('expenses');
      setEditingExpense(null);
      setExpenseForm({
        tournamentId: '',
        category: EXPENSE_CATEGORIES[0],
        amountInr: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        description: '',
        vendor: '',
        paymentMethod: 'UPI',
        paymentStatus: 'paid',
        receiptDataUrl: '',
      });
      setShowExpenseModal(true);
    }
  }, [openAddExpenseTrigger]);

  const tournamentTitleById = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t.title])),
    [tournaments]
  );

  const transactions = financeOverview?.transactions ?? [];
  const expenses = financeOverview?.expenses ?? [];
  const incomes = financeOverview?.incomes ?? [];
  const refunds = financeOverview?.refunds ?? [];
  const tournamentReports = financeOverview?.tournamentReports ?? [];

  const filteredTransactions = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txStatusFilter !== 'all' && tx.status !== txStatusFilter) return false;
      if (txGatewayFilter !== 'all' && tx.gateway !== txGatewayFilter) return false;
      if (txTournamentFilter !== 'all' && tx.tournament_id !== txTournamentFilter) return false;
      if (!q) return true;
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.order_id.toLowerCase().includes(q) ||
        (tx.payment_id ?? '').toLowerCase().includes(q) ||
        tx.player_name.toLowerCase().includes(q) ||
        (tx.player_email ?? '').toLowerCase().includes(q) ||
        tx.category_name.toLowerCase().includes(q)
      );
    });
  }, [transactions, txQuery, txStatusFilter, txGatewayFilter, txTournamentFilter]);

  const filteredExpenses = useMemo(() => {
    const q = expQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      const archived = Boolean(e.is_archived);
      if (!showArchivedExpenses && archived) return false;
      if (expCategoryFilter !== 'all' && e.category !== expCategoryFilter) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.vendor ?? '').toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q)
      );
    });
  }, [expenses, showArchivedExpenses, expCategoryFilter, expQuery]);

  const openPrintReceipt = async (tx: TransactionSummaryRow) => {
    try {
      const session = ckcService.getSession();
      const res = await fetch(
        `${ckcService.getApiBaseUrl()}/api/admin/registrations/${encodeURIComponent(tx.registration_id)}/receipt?format=html`,
        {
          headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
        }
      );
      if (!res.ok) {
        throw new Error(`Receipt download failed (${res.status})`);
      }
      const html = await res.text();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank');
      if (!win) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `CKC-Receipt-${tx.registration_id}.html`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to download receipt.');
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expenseForm.amountInr);
    if (!Number.isFinite(amount) || amount < 0) {
      onError('Expense amount must be a valid non-negative number.');
      return;
    }
    if (!expenseForm.description.trim()) {
      onError('Please enter an expense description.');
      return;
    }
    setBusy(true);
    try {
      if (editingExpense) {
        await ckcService.adminApi.updateExpense(editingExpense.id, {
          tournamentId: expenseForm.tournamentId || null,
          category: expenseForm.category,
          amountInr: Math.round(amount),
          expenseDate: expenseForm.expenseDate,
          description: expenseForm.description.trim(),
          vendor: expenseForm.vendor.trim(),
          paymentMethod: expenseForm.paymentMethod,
          paymentStatus: expenseForm.paymentStatus,
          ...(expenseForm.receiptDataUrl
            ? { receiptDataUrl: expenseForm.receiptDataUrl }
            : {}),
        });
        onToast('Updated expense voucher.');
      } else {
        await ckcService.adminApi.createExpense({
          tournamentId: expenseForm.tournamentId || null,
          category: expenseForm.category,
          amountInr: Math.round(amount),
          expenseDate: expenseForm.expenseDate,
          description: expenseForm.description.trim(),
          vendor: expenseForm.vendor.trim() || undefined,
          paymentMethod: expenseForm.paymentMethod,
          paymentStatus: expenseForm.paymentStatus,
          receiptDataUrl: expenseForm.receiptDataUrl || undefined,
        });
        onToast('Recorded new expense voucher.');
      }
      setShowExpenseModal(false);
      setEditingExpense(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseRecord) => {
    if (exp.payment_status === 'paid') {
      onError(
        'Safeguard: Paid expenses cannot be deleted. Archive the voucher or mark it unpaid first.'
      );
      return;
    }
    if (!window.confirm(`Delete unpaid expense "${exp.description}" (₹${exp.amount_inr})?`)) {
      return;
    }
    setBusy(true);
    try {
      await ckcService.adminApi.deleteExpense(exp.id);
      onToast('Deleted unpaid expense voucher.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleExpenseArchive = async (exp: ExpenseRecord) => {
    setBusy(true);
    try {
      await ckcService.adminApi.updateExpense(exp.id, {
        isArchived: !Boolean(exp.is_archived),
      });
      onToast(Boolean(exp.is_archived) ? 'Restored expense voucher.' : 'Archived expense voucher.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update expense archive state.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleExpensePaid = async (exp: ExpenseRecord) => {
    setBusy(true);
    try {
      const nextStatus = exp.payment_status === 'paid' ? 'unpaid' : 'paid';
      await ckcService.adminApi.updateExpense(exp.id, { paymentStatus: nextStatus });
      onToast(`Marked expense as ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update expense status.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(incomeForm.amountInr);
    if (!Number.isFinite(amount) || amount <= 0) {
      onError('Income amount must be greater than ₹0.');
      return;
    }
    if (!incomeForm.payerName.trim()) {
      onError('Payer or sponsor name is required.');
      return;
    }
    setBusy(true);
    try {
      await ckcService.adminApi.createFinanceIncome({
        tournamentId: incomeForm.tournamentId || null,
        sourceType: incomeForm.sourceType,
        payerName: incomeForm.payerName.trim(),
        amountInr: Math.round(amount),
        incomeDate: incomeForm.incomeDate,
        referenceNote: incomeForm.referenceNote.trim() || undefined,
        paymentMethod: incomeForm.paymentMethod,
        status: incomeForm.status,
      });
      setShowIncomeModal(false);
      setIncomeForm({
        tournamentId: '',
        sourceType: 'sponsorship',
        payerName: '',
        amountInr: '',
        incomeDate: new Date().toISOString().slice(0, 10),
        referenceNote: '',
        paymentMethod: 'Bank Transfer',
        status: 'received',
      });
      onToast('Recorded finance income entry.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save income record.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTargetTx) return;
    const amount = Number(refundAmountInput);
    if (!Number.isFinite(amount) || amount <= 0 || amount > refundTargetTx.amount_inr) {
      onError(`Refund amount must be between ₹1 and ₹${refundTargetTx.amount_inr}.`);
      return;
    }
    if (!refundReasonInput.trim()) {
      onError('A clear refund reason is required for the audit trail.');
      return;
    }
    setBusy(true);
    try {
      await ckcService.adminApi.createRefund({
        registrationId: refundTargetTx.registration_id,
        ledgerId: refundTargetTx.id,
        amountInr: Math.round(amount),
        reason: refundReasonInput.trim(),
      });
      setRefundTargetTx(null);
      setRefundAmountInput('');
      setRefundReasonInput('');
      onToast('Refund recorded and payment ledger synced.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to process refund.');
    } finally {
      setBusy(false);
    }
  };

  if (!financeOverview) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
        Loading live financial ledger, expenses, and tournament P&amp;L reports...
      </div>
    );
  }

  const { summary } = financeOverview;

  const summaryCards = [
    {
      label: 'Total Collected Income',
      value: `₹${summary.totalIncomeInr.toLocaleString('en-IN')}`,
      sub: 'Tournament + Academy + Sponsor + Other',
      icon: TrendingUp,
      tone: 'text-[#101828]',
    },
    {
      label: 'Tournament Revenue',
      value: `₹${summary.tournamentRevenueInr.toLocaleString('en-IN')}`,
      sub: 'Verified registration fees',
      icon: Trophy,
      tone: 'text-emerald-700',
    },
    {
      label: 'Academy Revenue',
      value: `₹${summary.academyRevenueInr.toLocaleString('en-IN')}`,
      sub: 'Recorded coaching batches/fees',
      icon: IndianRupee,
      tone: 'text-[#101828]',
    },
    {
      label: 'Sponsorship & Other',
      value: `₹${(summary.sponsorshipIncomeInr + summary.otherIncomeInr).toLocaleString('en-IN')}`,
      sub: `Sponsor ₹${summary.sponsorshipIncomeInr.toLocaleString('en-IN')} • Other ₹${summary.otherIncomeInr.toLocaleString('en-IN')}`,
      icon: CheckCircle2,
      tone: 'text-[#101828]',
    },
    {
      label: 'Total Expenses',
      value: `₹${summary.totalExpensesInr.toLocaleString('en-IN')}`,
      sub: `Paid ₹${summary.paidExpensesInr.toLocaleString('en-IN')} • Unpaid ₹${summary.unpaidExpensesInr.toLocaleString('en-IN')}`,
      icon: Receipt,
      tone: 'text-amber-700',
    },
    {
      label: 'Pending Payments',
      value: `₹${summary.pendingPaymentsInr.toLocaleString('en-IN')}`,
      sub: 'Awaiting gateway completion',
      icon: CreditCard,
      tone: 'text-amber-700',
    },
    {
      label: 'Refunds Processed',
      value: `₹${summary.refundsTotalInr.toLocaleString('en-IN')}`,
      sub: `${refunds.length} refund record(s)`,
      icon: RotateCcw,
      tone: 'text-[#475467]',
    },
    {
      label: 'Net Financial Position',
      value: `₹${summary.netFinancialPositionInr.toLocaleString('en-IN')}`,
      sub: 'Total Income − Expenses − Refunds',
      icon: summary.netFinancialPositionInr >= 0 ? TrendingUp : TrendingDown,
      tone: summary.netFinancialPositionInr >= 0 ? 'text-emerald-700' : 'text-rose-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Action Triggers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#101828]">
            Payment &amp; Finance Control
          </h3>
          <p className="text-xs text-[#667085]">
            Real-time database ledger, safeguarded expense vouchers, sponsorships, refunds, and Season 2 P&amp;L.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setExpenseForm({
                tournamentId: '',
                category: EXPENSE_CATEGORIES[0],
                amountInr: '',
                expenseDate: new Date().toISOString().slice(0, 10),
                description: '',
                vendor: '',
                paymentMethod: 'UPI',
                paymentStatus: 'paid',
                receiptDataUrl: '',
              });
              setShowExpenseModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </button>
          <button
            type="button"
            onClick={() => setShowIncomeModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.08] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Sponsor / Academy Income
          </button>
        </div>
      </div>

      {/* 8 Live Financial Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-[#667085]" />
              </div>
              <p className={`mt-2 font-display text-2xl font-bold ${card.tone}`}>{card.value}</p>
              <p className="mt-1 text-[11px] text-[#667085]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Finance Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EAECF0] pb-3">
        {(
          [
            { id: 'transactions', label: `Transactions & Receipts (${transactions.length})` },
            { id: 'expenses', label: `Expenses (${expenses.length})` },
            { id: 'income', label: `Sponsorship & Academy (${incomes.length})` },
            { id: 'reports', label: `Tournament P&L Report (${tournamentReports.length})` },
          ] as { id: FinanceSubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === tab.id
                ? 'bg-[#6D4AFF] text-white'
                : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: TRANSACTIONS & RECEIPTS */}
      {subTab === 'transactions' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#667085]" />
                <input
                  value={txQuery}
                  onChange={(e) => setTxQuery(e.target.value)}
                  placeholder="Search player, email, Order ID, Payment ID..."
                  className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] py-2 pl-8 pr-3 text-xs text-[#101828]"
                />
              </div>
              <select
                value={txStatusFilter}
                onChange={(e) => setTxStatusFilter(e.target.value)}
                className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
              >
                <option value="all">All Statuses</option>
                <option value="paid_verified">Paid Verified</option>
                <option value="pending_payment">Pending Payment</option>
                <option value="refunded">Refunded</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={txGatewayFilter}
                onChange={(e) => setTxGatewayFilter(e.target.value)}
                className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
              >
                <option value="all">All Gateways</option>
                <option value="razorpay">Razorpay</option>
                <option value="cashfree">Cashfree</option>
                <option value="phonepe">PhonePe</option>
                <option value="payu">PayU</option>
                <option value="manual">Manual / Cash</option>
              </select>
              <select
                value={txTournamentFilter}
                onChange={(e) => setTxTournamentFilter(e.target.value)}
                className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
              >
                <option value="all">All Tournaments</option>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ckc-finance-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
                  [
                    'Transaction ID',
                    'Registration ID',
                    'Order ID',
                    'Payment ID',
                    'Player',
                    'Email',
                    'Category',
                    'Gateway',
                    'Amount INR',
                    'Status',
                    'Refund Status',
                    'Date',
                  ],
                  filteredTransactions.map((tx) => [
                    tx.id,
                    tx.registration_id,
                    tx.order_id,
                    tx.payment_id ?? '',
                    tx.player_name,
                    tx.player_email ?? '',
                    tx.category_name,
                    tx.gateway,
                    tx.amount_inr,
                    tx.status,
                    tx.refund_status ?? '',
                    tx.created_at,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Transaction / Order</th>
                  <th className="px-4 py-3">Player &amp; Event</th>
                  <th className="px-4 py-3">Gateway &amp; Payment ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-mono-id">
                      <p className="font-semibold text-[#101828]">{tx.order_id}</p>
                      <p className="text-[10px] text-[#667085]">{tx.id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101828]">{tx.player_name}</p>
                      <p className="text-[11px] text-[#667085]">
                        {tx.category_name}
                        {tx.tournament_id && tournamentTitleById.get(tx.tournament_id)
                          ? ` • ${tournamentTitleById.get(tx.tournament_id)}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono-id">
                      <span className="uppercase text-[#475467]">{tx.gateway}</span>
                      <p className="text-[10px] text-[#667085]">
                        {tx.payment_id || 'Awaiting capture'}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#101828]">
                      ₹{Number(tx.amount_inr || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                          tx.status === 'paid_verified'
                            ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                            : tx.status === 'refunded'
                              ? 'border-rose-400/40 bg-rose-50 text-rose-700'
                              : tx.status === 'pending_payment'
                                ? 'border-amber-400/40 bg-amber-50 text-amber-700'
                                : 'border-[#EAECF0] bg-[#F9FAFB] text-[#475467]'
                        }`}
                      >
                        {tx.status}
                      </span>
                      {tx.refund_status && (
                        <p className="mt-1 font-mono-id text-[10px] text-rose-700">
                          Refund: {tx.refund_status}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono-id text-[11px] text-[#667085]">
                      {new Date(tx.created_at).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPrintReceipt(tx)}
                          className="inline-flex items-center gap-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                          title="Print / Download HTML Receipt"
                        >
                          <Printer className="h-3 w-3" />
                          Receipt
                        </button>
                        {tx.status === 'paid_verified' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTargetTx(tx);
                              setRefundAmountInput(String(tx.amount_inr));
                              setRefundReasonInput('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-rose-400/35 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                            title="Record Refund"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#667085]">
                      No payment ledger records match the active filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {refunds.length > 0 && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
              <h4 className="font-display text-sm font-bold text-[#101828]">
                Refund Audit Ledger ({refunds.length})
              </h4>
              <div className="mt-3 space-y-2 text-xs">
                {refunds.map((rf) => (
                  <div
                    key={rf.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-[#101828]">
                        ₹{rf.amount_inr.toLocaleString('en-IN')} • {rf.reason}
                      </p>
                      <p className="font-mono-id text-[10px] text-[#667085]">
                        Refund ID: {rf.id} • Reg: {rf.registration_id}
                      </p>
                    </div>
                    <span className="font-mono-id text-[10px] uppercase text-rose-700">
                      {rf.status} • {new Date(rf.created_at).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: EXPENSES */}
      {subTab === 'expenses' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#667085]" />
                <input
                  value={expQuery}
                  onChange={(e) => setExpQuery(e.target.value)}
                  placeholder="Search vendor, description, category..."
                  className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] py-2 pl-8 pr-3 text-xs text-[#101828]"
                />
              </div>
              <select
                value={expCategoryFilter}
                onChange={(e) => setExpCategoryFilter(e.target.value)}
                className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
              >
                <option value="all">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#344054]">
                <input
                  type="checkbox"
                  checked={showArchivedExpenses}
                  onChange={(e) => setShowArchivedExpenses(e.target.checked)}
                />
                Show Archived
              </label>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ckc-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
                  [
                    'ID',
                    'Date',
                    'Category',
                    'Description',
                    'Vendor',
                    'Tournament',
                    'Amount INR',
                    'Method',
                    'Status',
                    'Archived',
                  ],
                  filteredExpenses.map((e) => [
                    e.id,
                    e.expense_date,
                    e.category,
                    e.description,
                    e.vendor ?? '',
                    (e.tournament_id && tournamentTitleById.get(e.tournament_id)) || 'Club General',
                    e.amount_inr,
                    e.payment_method,
                    e.payment_status,
                    Boolean(e.is_archived) ? 'Yes' : 'No',
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Date &amp; Category</th>
                  <th className="px-4 py-3">Description &amp; Vendor</th>
                  <th className="px-4 py-3">Tournament Scope</th>
                  <th className="px-4 py-3">Amount &amp; Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                {filteredExpenses.map((exp) => {
                  const archived = Boolean(exp.is_archived);
                  return (
                    <tr
                      key={exp.id}
                      className={`hover:bg-white/[0.03] ${archived ? 'opacity-60' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono-id font-semibold text-[#101828]">{exp.expense_date}</p>
                        <p className="text-[11px] text-[#667085]">{exp.category}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#101828]">{exp.description}</p>
                        <p className="text-[11px] text-[#667085]">
                          Vendor: {exp.vendor || 'Not specified'} • {exp.id}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#475467]">
                        {(exp.tournament_id && tournamentTitleById.get(exp.tournament_id)) ||
                          'General Club Operation'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#101828]">
                          ₹{Number(exp.amount_inr || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-[#667085]">{exp.payment_method}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleExpensePaid(exp)}
                          className={`rounded-full border px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                            exp.payment_status === 'paid'
                              ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                              : 'border-amber-400/40 bg-amber-50 text-amber-700'
                          }`}
                          title="Toggle Paid / Unpaid"
                        >
                          {exp.payment_status}
                        </button>
                        {archived && (
                          <span className="ml-1.5 rounded border border-[#EAECF0] px-1.5 py-0.5 font-mono-id text-[9px] uppercase text-[#667085]">
                            Archived
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {exp.receipt_path && (
                            <a
                              href={ckcService.adminApi.getReceiptUrl(exp.receipt_path)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-2 py-1 text-[11px] text-[#101828] hover:border-[#D0D5DD]"
                              title="View Receipt File"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Voucher
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(exp);
                              setExpenseForm({
                                tournamentId: exp.tournament_id ?? '',
                                category: exp.category,
                                amountInr: String(exp.amount_inr),
                                expenseDate: exp.expense_date,
                                description: exp.description,
                                vendor: exp.vendor ?? '',
                                paymentMethod: exp.payment_method,
                                paymentStatus: exp.payment_status,
                                receiptDataUrl: '',
                              });
                              setShowExpenseModal(true);
                            }}
                            className="rounded border border-[#EAECF0] p-1.5 text-[#344054] hover:border-[#D0D5DD] hover:text-[#101828]"
                            title="Edit Expense"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleExpenseArchive(exp)}
                            className="rounded border border-[#EAECF0] p-1.5 text-[#344054] hover:border-[#D0D5DD] hover:text-[#101828]"
                            title={archived ? 'Restore Expense' : 'Archive Expense'}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || exp.payment_status === 'paid'}
                            onClick={() => void handleDeleteExpense(exp)}
                            className={`rounded border p-1.5 ${
                              exp.payment_status === 'paid'
                                ? 'cursor-not-allowed border-[#EAECF0] text-zinc-600'
                                : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            }`}
                            title={
                              exp.payment_status === 'paid'
                                ? 'Paid expenses cannot be deleted (archive or mark unpaid first)'
                                : 'Delete Unpaid Expense'
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#667085]">
                      No expense vouchers recorded yet. Use &ldquo;Add Expense&rdquo; to log club or tournament costs.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SPONSORSHIP & ACADEMY INCOME */}
      {subTab === 'income' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Date &amp; Source</th>
                  <th className="px-4 py-3">Payer / Sponsor</th>
                  <th className="px-4 py-3">Linked Tournament</th>
                  <th className="px-4 py-3">Amount &amp; Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reference Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                {incomes.map((inc) => (
                  <tr key={inc.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <p className="font-mono-id font-semibold text-[#101828]">{inc.income_date}</p>
                      <span className="mt-0.5 inline-block rounded border border-[#EAECF0] bg-[#F9FAFB] px-2 py-0.5 font-mono-id text-[10px] uppercase text-[#101828]">
                        {inc.source_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#101828]">{inc.payer_name}</td>
                    <td className="px-4 py-3 text-[#475467]">
                      {(inc.tournament_id && tournamentTitleById.get(inc.tournament_id)) ||
                        'Club General / Academy'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-emerald-700">
                        ₹{Number(inc.amount_inr || 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[#667085]">{inc.payment_method}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                          inc.status === 'received'
                            ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                            : 'border-amber-400/40 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#475467]">{inc.reference_note || '—'}</td>
                  </tr>
                ))}
                {incomes.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#667085]">
                      No sponsorship or academy income entries recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: TOURNAMENT-WISE P&L REPORT */}
      {subTab === 'reports' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#475467]">
              Live tournament profitability including expected vs actual entry fees, sponsorships, direct expenses, refunds, and prize commitments.
            </p>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ckc-tournament-pnl-${new Date().toISOString().slice(0, 10)}.csv`,
                  [
                    'Tournament ID',
                    'Tournament',
                    'Total Registrations',
                    'Paid Registrations',
                    'Expected Revenue INR',
                    'Actual Revenue INR',
                    'Sponsorship INR',
                    'Expenses INR',
                    'Refunds INR',
                    'Prize Commitments INR',
                    'Net Profit/Loss INR',
                  ],
                  tournamentReports.map((rep) => [
                    rep.tournamentId,
                    rep.title,
                    rep.totalRegistrations,
                    rep.paidRegistrations,
                    rep.expectedRevenueInr,
                    rep.actualRevenueInr,
                    rep.sponsorshipInr,
                    rep.expensesInr,
                    rep.refundsInr,
                    rep.prizeCommitmentsInr,
                    rep.netProfitLossInr,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
            >
              <Download className="h-3.5 w-3.5" />
              Export P&amp;L CSV
            </button>
          </div>

          {tournamentReports.map((rep) => (
            <div key={rep.tournamentId} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EAECF0] pb-4">
                <div>
                  <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#101828]">
                    {rep.tournamentId === 'mind-masters-open-s2' ? 'Flagship Event' : 'Tournament P&L'}
                  </span>
                  <h4 className="mt-2 font-display text-lg font-bold text-[#101828]">{rep.title}</h4>
                  <p className="text-xs text-[#667085]">
                    {rep.paidRegistrations} paid of {rep.totalRegistrations} active registrations
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
                    Net Profit / Loss (incl. Prize Pool)
                  </p>
                  <p
                    className={`font-display text-2xl font-bold ${
                      rep.netProfitLossInr >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    ₹{rep.netProfitLossInr.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Expected Fees</p>
                  <p className="mt-1 font-display text-base font-bold text-[#101828]">
                    ₹{rep.expectedRevenueInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Actual Collected</p>
                  <p className="mt-1 font-display text-base font-bold text-emerald-700">
                    ₹{rep.actualRevenueInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Sponsorship</p>
                  <p className="mt-1 font-display text-base font-bold text-[#101828]">
                    ₹{rep.sponsorshipInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Expenses</p>
                  <p className="mt-1 font-display text-base font-bold text-amber-700">
                    ₹{rep.expensesInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Refunds</p>
                  <p className="mt-1 font-display text-base font-bold text-rose-700">
                    ₹{rep.refundsInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">Prize Commitments</p>
                  <p className="mt-1 font-display text-base font-bold text-[#101828]">
                    ₹{rep.prizeCommitmentsInr.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {rep.categories.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[#EAECF0] bg-[#F9FAFB]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EAECF0] font-mono-id text-[10px] uppercase text-[#667085]">
                      <tr>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Registrations</th>
                        <th className="px-4 py-2.5">Paid Entries</th>
                        <th className="px-4 py-2.5">Expected Fees</th>
                        <th className="px-4 py-2.5">Actual Collected</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                      {rep.categories.map((cat) => (
                        <tr key={cat.categoryId}>
                          <td className="px-4 py-2.5 font-semibold text-[#101828]">{cat.name}</td>
                          <td className="px-4 py-2.5">{cat.registrations}</td>
                          <td className="px-4 py-2.5 text-emerald-700">{cat.paidRegistrations}</td>
                          <td className="px-4 py-2.5">₹{cat.expectedInr.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-2.5 font-semibold text-[#101828]">
                            ₹{cat.actualInr.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ADD / EDIT EXPENSE MODAL */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveExpense(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowExpenseModal(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              {editingExpense ? 'Edit Expense Voucher' : 'Add Expense Voucher'}
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Category</label>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Amount (₹ INR)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={expenseForm.amountInr}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amountInr: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Expense Date</label>
                <input
                  type="date"
                  required
                  value={expenseForm.expenseDate}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Linked Tournament</label>
                <select
                  value={expenseForm.tournamentId}
                  onChange={(e) => setExpenseForm({ ...expenseForm, tournamentId: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="">General Club Expense</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">Description</label>
              <input
                required
                placeholder="e.g. Hall booking advance for Day 1-4"
                value={expenseForm.description}
                onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-semibold text-[#344054]">Vendor</label>
                <input
                  placeholder="Vendor / Arbiter"
                  value={expenseForm.vendor}
                  onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Payment Method</label>
                <select
                  value={expenseForm.paymentMethod}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, paymentMethod: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Payment Status</label>
                <select
                  value={expenseForm.paymentStatus}
                  onChange={(e) =>
                    setExpenseForm({
                      ...expenseForm,
                      paymentStatus: e.target.value as 'paid' | 'unpaid',
                    })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">
                Receipt / Bill Upload (JPG, PNG, WEBP, PDF — max 3 MB)
              </label>
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#EAECF0] bg-[#F9FAFB] px-3 py-2.5 text-[#475467] hover:border-[#D0D5DD]">
                <Upload className="h-4 w-4 shrink-0" />
                <span>
                  {expenseForm.receiptDataUrl
                    ? 'New receipt file attached'
                    : editingExpense?.receipt_path
                      ? 'Replace existing receipt file (optional)'
                      : 'Choose receipt image or PDF (optional)'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await readFileAsDataUrl(file);
                      setExpenseForm((prev) => ({ ...prev, receiptDataUrl: dataUrl }));
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Could not load receipt file.');
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {busy ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense Voucher'}
            </button>
          </form>
        </div>
      )}

      {/* ADD INCOME MODAL */}
      {showIncomeModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveIncome(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative w-full max-w-md space-y-3 rounded-2xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowIncomeModal(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">Record Sponsorship / Academy Income</h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Income Source</label>
                <select
                  value={incomeForm.sourceType}
                  onChange={(e) =>
                    setIncomeForm({
                      ...incomeForm,
                      sourceType: e.target.value as 'sponsorship' | 'academy' | 'other',
                    })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="sponsorship">Sponsorship</option>
                  <option value="academy">Academy Fees</option>
                  <option value="other">Other Club Income</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Amount (₹ INR)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={incomeForm.amountInr}
                  onChange={(e) => setIncomeForm({ ...incomeForm, amountInr: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">Payer / Sponsor Name</label>
              <input
                required
                placeholder="Sponsor company or Academy student/batch"
                value={incomeForm.payerName}
                onChange={(e) => setIncomeForm({ ...incomeForm, payerName: e.target.value })}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Date</label>
                <input
                  type="date"
                  required
                  value={incomeForm.incomeDate}
                  onChange={(e) => setIncomeForm({ ...incomeForm, incomeDate: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Linked Tournament</label>
                <select
                  value={incomeForm.tournamentId}
                  onChange={(e) => setIncomeForm({ ...incomeForm, tournamentId: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="">General Club / Academy</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Method</label>
                <select
                  value={incomeForm.paymentMethod}
                  onChange={(e) => setIncomeForm({ ...incomeForm, paymentMethod: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Status</label>
                <select
                  value={incomeForm.status}
                  onChange={(e) =>
                    setIncomeForm({
                      ...incomeForm,
                      status: e.target.value as 'received' | 'pending',
                    })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="received">Received</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">Reference / Transaction Note</label>
              <input
                placeholder="UTR number, agreement tier, or batch name"
                value={incomeForm.referenceNote}
                onChange={(e) => setIncomeForm({ ...incomeForm, referenceNote: e.target.value })}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {busy ? 'Recording...' : 'Record Income Entry'}
            </button>
          </form>
        </div>
      )}

      {/* SAFEGUARDED REFUND MODAL */}
      {refundTargetTx && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSubmitRefund(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative w-full max-w-md space-y-3 rounded-2xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setRefundTargetTx(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-rose-700">
              <FileText className="h-4 w-4" />
              <h4 className="font-display text-lg font-bold text-[#101828]">Record Verified Refund</h4>
            </div>
            <p className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] p-3 text-[11px] text-[#475467]">
              Player: <strong className="text-[#101828]">{refundTargetTx.player_name}</strong> • Order:{' '}
              <span className="font-mono-id">{refundTargetTx.order_id}</span> • Paid: ₹
              {refundTargetTx.amount_inr}
            </p>
            <div>
              <label className="block font-semibold text-[#344054]">
                Refund Amount (₹ INR, max ₹{refundTargetTx.amount_inr})
              </label>
              <input
                type="number"
                min="1"
                max={refundTargetTx.amount_inr}
                required
                value={refundAmountInput}
                onChange={(e) => setRefundAmountInput(e.target.value)}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">
                Refund Reason (logged to audit trail)
              </label>
              <textarea
                rows={3}
                required
                placeholder="Duplicate payment, withdrawal before deadline, category cancellation..."
                value={refundReasonInput}
                onChange={(e) => setRefundReasonInput(e.target.value)}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {busy ? 'Recording Refund...' : 'Confirm & Sync Payment Ledger'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
