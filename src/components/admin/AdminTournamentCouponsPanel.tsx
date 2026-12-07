import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { ManagedTournament, TournamentCouponRecord } from '../../types/ckc';

interface AdminTournamentCouponsPanelProps {
  tournaments: ManagedTournament[];
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

function generateRandomCouponCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CKC-${suffix}`;
}

export const AdminTournamentCouponsPanel: React.FC<AdminTournamentCouponsPanelProps> = ({
  tournaments,
  onToast,
  onError,
}) => {
  const [coupons, setCoupons] = useState<TournamentCouponRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [code, setCode] = useState(() => generateRandomCouponCode());
  const [discountType, setDiscountType] = useState<'pct' | 'inr'>('pct');
  const [discountValue, setDiscountValue] = useState('25');
  const [tournamentId, setTournamentId] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ckcService.adminApi.getTournamentCoupons();
      setCoupons(res.coupons ?? []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load tournament coupons.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const numericVal = Number(discountValue);
    if (cleanCode.length < 3) {
      onError('Coupon code must be at least 3 alphanumeric characters.');
      return;
    }
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      onError('Enter a valid discount value greater than 0.');
      return;
    }
    if (discountType === 'pct' && numericVal > 100) {
      onError('Percentage discount cannot exceed 100%.');
      return;
    }

    setSaving(true);
    try {
      await ckcService.adminApi.createTournamentCoupon({
        code: cleanCode,
        tournamentId: tournamentId || undefined,
        discountPct: discountType === 'pct' ? numericVal : 0,
        discountInr: discountType === 'inr' ? numericVal : 0,
        maxUses: maxUses.trim() ? Math.max(1, Number(maxUses)) : undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      onToast(`Coupon ${cleanCode} created.`);
      setCode(generateRandomCouponCode());
      setMaxUses('');
      setExpiresAt('');
      await loadCoupons();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: TournamentCouponRecord) => {
    const nextActive = !Boolean(c.is_active);
    try {
      await ckcService.adminApi.updateTournamentCoupon(c.id, { isActive: nextActive });
      onToast(`Coupon ${c.code} ${nextActive ? 'activated' : 'paused'}.`);
      await loadCoupons();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update coupon.');
    }
  };

  const handleDelete = async (c: TournamentCouponRecord) => {
    if (!confirm(`Delete coupon "${c.code}"? This cannot be undone.`)) return;
    try {
      await ckcService.adminApi.deleteTournamentCoupon(c.id);
      onToast(`Coupon ${c.code} deleted.`);
      await loadCoupons();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete coupon.');
    }
  };

  const handleCopy = async (c: TournamentCouponRecord) => {
    try {
      await navigator.clipboard.writeText(c.code);
      setCopiedId(c.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === c.id ? null : prev)), 2000);
    } catch (_) {}
  };

  const tournamentTitleMap = new Map(tournaments.map((t) => [t.id, t.title]));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EAECF0] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#6D4AFF]">
                <Tag className="h-4 w-4" />
              </div>
              <h3 className="font-display text-base font-bold text-[#101828]">
                Admin Tournament Coupon Generator
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#667085]">
              Private admin-only discount codes for tournament entry fees. These codes are never listed in the Player Discounts tab or public promos—share the code directly with a player to apply at checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCoupons()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Coupon Code *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                placeholder="CKC-25OFF"
                className="font-mono-id w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs uppercase text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCode(generateRandomCouponCode())}
                title="Generate random code"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#6D4AFF]" />
                Random
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Discount Type &amp; Value *
            </label>
            <div className="flex gap-2">
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'pct' | 'inr')}
                className="rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              >
                <option value="pct">Percent (%)</option>
                <option value="inr">Flat (₹)</option>
              </select>
              <input
                type="number"
                required
                min={1}
                max={discountType === 'pct' ? 100 : undefined}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === 'pct' ? '25' : '200'}
                className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Tournament Scope
            </label>
            <select
              value={tournamentId}
              onChange={(e) => setTournamentId(e.target.value)}
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
            >
              <option value="">All Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Max Uses (Optional)
            </label>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Expiry Date &amp; Time (Optional)
            </label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#5B35F5] disabled:opacity-60"
            >
              {saving ? 'Generating...' : 'Generate & Save Coupon'}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <h4 className="font-display text-sm font-bold text-[#101828]">
            Generated Coupons ({coupons.length})
          </h4>
        </div>

        {coupons.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F9FAFB] py-10 text-center text-xs text-[#667085]">
            No tournament coupons generated yet. Create one above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="py-2.5 pr-4">Code</th>
                  <th className="py-2.5 pr-4">Discount</th>
                  <th className="py-2.5 pr-4">Scope</th>
                  <th className="py-2.5 pr-4">Usage</th>
                  <th className="py-2.5 pr-4">Expires</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {coupons.map((c) => {
                  const active = Boolean(c.is_active);
                  const expired = Boolean(c.expires_at && Date.parse(c.expires_at) <= Date.now());
                  return (
                    <tr key={c.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-id rounded-lg border border-[#E4DBFF] bg-[#F3EEFF] px-2.5 py-1 font-bold text-[#6D4AFF]">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(c)}
                            title="Copy coupon code"
                            className="rounded-lg p-1 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]"
                          >
                            {copiedId === c.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#101828]">
                        {Number(c.discount_pct ?? 0) > 0
                          ? `${c.discount_pct}% OFF`
                          : `₹${Number(c.discount_inr ?? 0).toLocaleString('en-IN')} OFF`}
                      </td>
                      <td className="py-3 pr-4 text-[#475467]">
                        {c.tournament_id
                          ? tournamentTitleMap.get(c.tournament_id) ?? c.tournament_id
                          : 'All Tournaments'}
                      </td>
                      <td className="py-3 pr-4 font-mono-id text-[#475467]">
                        {c.used_count ?? 0} / {c.max_uses != null ? c.max_uses : '∞'}
                      </td>
                      <td className="py-3 pr-4 text-[#667085]">
                        {c.expires_at
                          ? new Date(c.expires_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Never'}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                            expired
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {expired ? 'Expired' : active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(c)}
                            title={active ? 'Pause coupon' : 'Activate coupon'}
                            className="rounded-lg border border-[#D0D5DD] bg-white p-1.5 text-[#344054] hover:bg-[#F9FAFB]"
                          >
                            {active ? (
                              <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(c)}
                            title="Delete coupon"
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
