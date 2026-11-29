import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Handshake,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  AdminInquiryRow,
  SiteCmsConfig,
  SiteCmsSponsorItem,
} from '../../types/ckc';

interface AdminMarketingViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminMarketingView: React.FC<AdminMarketingViewProps> = ({
  onToast,
  onError,
}) => {
  const [cmsConfig, setCmsConfig] = useState<SiteCmsConfig | null>(null);
  const [sponsors, setSponsors] = useState<SiteCmsSponsorItem[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newSponsor, setNewSponsor] = useState<SiteCmsSponsorItem>({
    name: '',
    tier: 'Gold Partner',
    note: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [cmsRes, inqRes] = await Promise.all([
        ckcService.adminApi.getCmsState(),
        ckcService.adminApi.getInquiries().catch(() => [] as AdminInquiryRow[]),
      ]);
      const activeCfg = cmsRes.draft || cmsRes.published;
      setCmsConfig(activeCfg);
      setSponsors(activeCfg.sponsors ?? []);
      setInquiries(
        inqRes.filter(
          (i: AdminInquiryRow) =>
            i.category.toLowerCase().includes('sponsor') ||
            i.category.toLowerCase().includes('partner') ||
            i.category.toLowerCase().includes('school') ||
            i.category.toLowerCase().includes('college')
        )
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load marketing data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleAddSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSponsor.name.trim()) return;
    setSponsors((prev) => [
      ...prev,
      {
        name: newSponsor.name.trim(),
        tier: (newSponsor.tier || '').trim() || 'Partner',
        note: newSponsor.note?.trim() || '',
      },
    ]);
    setNewSponsor({ name: '', tier: 'Gold Partner', note: '' });
  };

  const handlePublishSponsors = async () => {
    if (!cmsConfig) return;
    setSaving(true);
    onError('');
    try {
      const updated: SiteCmsConfig = { ...cmsConfig, sponsors };
      await ckcService.adminApi.saveCmsDraft({ draft: updated });
      await ckcService.adminApi.publishCmsSite();
      setCmsConfig(updated);
      onToast('Sponsors & partnerships published live to the public website.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to publish sponsors.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Marketing &amp; Sponsorship Management
          </h2>
          <p className="text-xs text-zinc-400">
            Manage official club sponsors, institutional partnership leads, and promotional visibility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-white/50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handlePublishSponsors()}
            disabled={saving || !cmsConfig}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Publishing...' : 'Publish Sponsors Live'}
          </button>
        </div>
      </div>

      {/* Add Sponsor Form */}
      <form onSubmit={handleAddSponsor} className="liquid-glass rounded-2xl p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
          <Handshake className="h-4 w-4" />
          Add Sponsor or Partner
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            required
            placeholder="Organization / Brand Name *"
            value={newSponsor.name}
            onChange={(e) => setNewSponsor({ ...newSponsor, name: e.target.value })}
            className="rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
          />
          <select
            value={newSponsor.tier}
            onChange={(e) => setNewSponsor({ ...newSponsor, tier: e.target.value })}
            className="rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-white"
          >
            <option value="Title Sponsor">Title Sponsor</option>
            <option value="Gold Partner">Gold Partner</option>
            <option value="Silver Partner">Silver Partner</option>
            <option value="Institutional Partner">Institutional Partner</option>
            <option value="Media Partner">Media Partner</option>
          </select>
          <input
            placeholder="Tagline / Note (optional)"
            value={newSponsor.note ?? ''}
            onChange={(e) => setNewSponsor({ ...newSponsor, note: e.target.value })}
            className="rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/90 px-4 py-2 text-xs font-bold text-black hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to List
          </button>
        </div>
      </form>

      {/* Active Sponsors List */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-white">
          Published Sponsors &amp; Partners ({sponsors.length})
        </h3>
        {sponsors.length === 0 ? (
          <p className="mt-4 text-xs text-zinc-400">
            No sponsors added yet. Add one above and click &quot;Publish Sponsors Live&quot;.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sponsors.map((sp, idx) => (
              <div
                key={`${sp.name}-${idx}`}
                className="liquid-glass-subtle flex items-start justify-between gap-3 rounded-xl p-4"
              >
                <div>
                  <span className="font-mono-id rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-2 py-0.5 text-[10px] uppercase text-[#d4af37]">
                    {sp.tier}
                  </span>
                  <p className="mt-2 font-display text-sm font-bold text-white">{sp.name}</p>
                  {sp.note && <p className="mt-1 text-[11px] text-zinc-400">{sp.note}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setSponsors((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                  title="Remove sponsor"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Partnership & Sponsorship Inquiries */}
      <div className="liquid-glass rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-[#d4af37]" />
          <h3 className="font-display text-sm font-bold text-white">
            Sponsorship &amp; Institutional Partnership Inquiries ({inquiries.length})
          </h3>
        </div>
        {inquiries.length === 0 ? (
          <p className="mt-4 text-xs text-zinc-400">
            No sponsorship or institutional partnership inquiries yet.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {inq.name} {inq.organization ? `(${inq.organization})` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {inq.email} • {inq.category}
                  </p>
                  <p className="mt-1 text-zinc-300">{inq.message}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] uppercase text-zinc-200">
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  {inq.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
