import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Handshake,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  AdminInquiryRow,
  ManagedTournament,
  MarketingLeadRecord,
  SiteCmsConfig,
  SiteCmsSponsorItem,
} from '../../types/ckc';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.readAsDataURL(file);
  });
}

function parseBulkLeads(raw: string): Array<{ name: string; email: string; city?: string }> {
  const results: Array<{ name: string; email: string; city?: string }> = [];
  for (const lineRaw of raw.split(/\r?\n/)) {
    const line = lineRaw.trim();
    if (!line) continue;
    const angleMatch = /^(.+?)\s*<([^>\s]+@[^>\s]+)>$/.exec(line);
    if (angleMatch) {
      results.push({ name: angleMatch[1].trim(), email: angleMatch[2].trim().toLowerCase() });
      continue;
    }
    const parts = line.split(/[,|\t;]+/).map((p) => p.trim()).filter(Boolean);
    const emailIdx = parts.findIndex((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
    if (emailIdx >= 0) {
      const email = parts[emailIdx].toLowerCase();
      const name = parts.find((_, i) => i !== emailIdx) || email.split('@')[0];
      const city = parts.find((_, i) => i !== emailIdx && parts[i] !== name);
      results.push({ name, email, city });
    }
  }
  return results;
}

function buildPremadeTournamentEmail(t?: ManagedTournament) {
  if (!t) {
    return {
      subject: 'Join Chess Knight Club Tournament — Registrations Open!',
      bodyText:
        'Dear {{player_name}},\n\nYou are invited to participate in our upcoming Chess Knight Club Over-The-Board Tournament!\n\n• Categories: Under 13, Under 15, Under 19 & Open\n• Cash Prizes, Trophies, Medals & Official Certificates\n• Transparent Swiss Pairings & Live Standings\n\nRegister now: https://www.chessknightclub.in/tournaments\n\nSee you at the board!\nTeam Chess Knight Club',
      imageUrl: 'https://www.chessknightclub.in/images/tournament-showcase.jpg',
    };
  }
  const cats = (t.categories ?? [])
    .map((c) => `${c.name} (₹${c.entryFeeInr})`)
    .join(' • ');
  return {
    subject: `${t.title}${t.seasonLabel ? ` — ${t.seasonLabel}` : ''} | Registrations Open!`,
    bodyText: `Dear {{player_name}},\n\nYou are invited to register for ${t.title}${t.seasonLabel ? ` (${t.seasonLabel})` : ''}!\n\n• Dates: ${t.startDateLabel || 'TBA'}\n• Venue: ${t.venue || 'Firozabad, Uttar Pradesh'}\n• Total Prize Pool: ₹${Number(t.prizePoolInr ?? 0).toLocaleString('en-IN')}\n${cats ? `• Categories & Entry Fees: ${cats}\n` : ''}• Official CKC Certificates & Medals\n\nRegister online now: https://www.chessknightclub.in/tournaments/${t.id}\n\nWarm regards,\nTeam Chess Knight Club`,
    imageUrl: t.posterUrl || 'https://www.chessknightclub.in/images/tournament-showcase.jpg',
  };
}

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
  const [leads, setLeads] = useState<MarketingLeadRecord[]>([]);
  const [tournaments, setTournaments] = useState<ManagedTournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Leads state
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCity, setLeadCity] = useState('');
  const [bulkLeadsText, setBulkLeadsText] = useState('');
  const [addingLeads, setAddingLeads] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [leadSearch, setLeadSearch] = useState('');

  // Quick tournament email campaign state
  const [promoTournamentId, setPromoTournamentId] = useState('');
  const [promoSubject, setPromoSubject] = useState(buildPremadeTournamentEmail().subject);
  const [promoBody, setPromoBody] = useState(buildPremadeTournamentEmail().bodyText);
  const [promoImageUrl, setPromoImageUrl] = useState(buildPremadeTournamentEmail().imageUrl);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sendingPromo, setSendingPromo] = useState(false);

  const [newSponsor, setNewSponsor] = useState<SiteCmsSponsorItem>({
    name: '',
    tier: 'Gold Partner',
    note: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [cmsRes, inqRes, leadsRes, toursRes] = await Promise.all([
        ckcService.adminApi.getCmsState(),
        ckcService.adminApi.getInquiries().catch(() => [] as AdminInquiryRow[]),
        ckcService.adminApi.getMarketingLeads().catch(() => [] as MarketingLeadRecord[]),
        ckcService.adminApi.getTournaments().catch(() => [] as ManagedTournament[]),
      ]);
      const activeCfg = cmsRes.draft || cmsRes.published;
      setCmsConfig(activeCfg);
      setSponsors(activeCfg.sponsors ?? []);
      setLeads(leadsRes);
      setTournaments(toursRes);
      if (toursRes.length > 0 && !promoTournamentId) {
        const first = toursRes[0];
        setPromoTournamentId(first.id);
        const tpl = buildPremadeTournamentEmail(first);
        setPromoSubject(tpl.subject);
        setPromoBody(tpl.bodyText);
        setPromoImageUrl(tpl.imageUrl);
      }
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

  const handleAddSingleLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    setAddingLeads(true);
    onError('');
    try {
      const res = await ckcService.adminApi.addMarketingLeads([
        { name: leadName.trim(), email: leadEmail.trim(), city: leadCity.trim() || undefined },
      ]);
      setLeads(res.leads);
      setLeadName('');
      setLeadEmail('');
      setLeadCity('');
      onToast(
        res.addedCount > 0
          ? 'Lead added to Tournament Email Marketing list.'
          : 'Lead skipped (already exists or invalid email).'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add lead.');
    } finally {
      setAddingLeads(false);
    }
  };

  const handleBulkAddLeads = async () => {
    const parsed = parseBulkLeads(bulkLeadsText);
    if (parsed.length === 0) {
      onError('No valid emails found. Use lines like: Rahul Sharma, rahul@gmail.com');
      return;
    }
    setAddingLeads(true);
    onError('');
    try {
      const res = await ckcService.adminApi.addMarketingLeads(parsed);
      setLeads(res.leads);
      setBulkLeadsText('');
      onToast(`Added ${res.addedCount} lead(s)${res.skippedCount ? ` (${res.skippedCount} duplicate/invalid skipped)` : ''}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add leads.');
    } finally {
      setAddingLeads(false);
    }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      const res = await ckcService.adminApi.deleteMarketingLead(id);
      setLeads(res.leads);
      setSelectedLeadIds((prev) => prev.filter((x) => x !== id));
      onToast('Lead removed.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove lead.');
    }
  };

  const handleApplyTournamentTemplate = (tId: string) => {
    setPromoTournamentId(tId);
    const found = tournaments.find((t) => t.id === tId);
    const tpl = buildPremadeTournamentEmail(found);
    setPromoSubject(tpl.subject);
    setPromoBody(tpl.bodyText);
    setPromoImageUrl(tpl.imageUrl);
  };

  const handleSendToLeads = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIds = selectedLeadIds.length > 0 ? selectedLeadIds : undefined;
    const count = targetIds ? targetIds.length : leads.length;
    if (count === 0) {
      onError('Add at least one lead before sending a tournament marketing email.');
      return;
    }
    setSendingPromo(true);
    onError('');
    try {
      const res = await ckcService.adminApi.sendEmailCampaign({
        templateKey: 'tournament_promo',
        targetGroup: 'marketing_leads',
        tournamentId: promoTournamentId || undefined,
        subject: promoSubject.trim(),
        bodyText: promoBody.trim(),
        imageUrl: promoImageUrl.trim() || undefined,
        leadIds: targetIds,
        confirmRecipientCount: count,
      });
      onToast(
        res.campaign.delivery_status === 'sent'
          ? `Sent tournament email to ${res.campaign.sent_count} lead(s)!`
          : `Campaign logged (${res.campaign.delivery_status}): ${res.campaign.sent_count}/${count} sent.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to send tournament marketing email.');
    } finally {
      setSendingPromo(false);
    }
  };

  const filteredLeads = leads.filter((l) => {
    const q = leadSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.name.toLowerCase().includes(q) ||
      l.email.toLowerCase().includes(q) ||
      (l.city ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828]">
            Marketing &amp; Sponsorship Management
          </h2>
          <p className="text-xs text-[#667085]">
            Manage official club sponsors, institutional partnership leads, and promotional visibility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handlePublishSponsors()}
            disabled={saving || !cmsConfig}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-5 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Publishing...' : 'Publish Sponsors Live'}
          </button>
        </div>
      </div>

      {/* Add Sponsor Form */}
      <form onSubmit={handleAddSponsor} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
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
            className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
          />
          <select
            value={newSponsor.tier}
            onChange={(e) => setNewSponsor({ ...newSponsor, tier: e.target.value })}
            className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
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
            className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6D4AFF]/90 px-4 py-2 text-xs font-bold text-[#101828] hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to List
          </button>
        </div>
      </form>

      {/* Active Sponsors List */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-[#101828]">
          Published Sponsors &amp; Partners ({sponsors.length})
        </h3>
        {sponsors.length === 0 ? (
          <p className="mt-4 text-xs text-[#667085]">
            No sponsors added yet. Add one above and click &quot;Publish Sponsors Live&quot;.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sponsors.map((sp, idx) => (
              <div
                key={`${sp.name}-${idx}`}
                className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex items-start justify-between gap-3 rounded-xl p-4"
              >
                <div>
                  <span className="font-mono-id rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-2 py-0.5 text-[10px] uppercase text-[#d4af37]">
                    {sp.tier}
                  </span>
                  <p className="mt-2 font-display text-sm font-bold text-[#101828]">{sp.name}</p>
                  {sp.note && <p className="mt-1 text-[11px] text-[#667085]">{sp.note}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setSponsors((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1.5 text-[#667085] hover:bg-rose-50 hover:text-rose-700"
                  title="Remove sponsor"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tournament Email Marketing & Leads */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#101828]">
              <Mail className="h-4 w-4 text-[#d4af37]" />
              Tournament Email Marketing &amp; Leads ({leads.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#667085]">
              Add player/parent leads (single or bulk), then send premade tournament info emails with a poster image via Email Center.
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Add Single + Bulk Leads */}
          <div className="space-y-4">
            <form onSubmit={handleAddSingleLead} className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-[#101828]">Add Single Lead</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  required
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Lead Name *"
                  className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
                <input
                  required
                  type="email"
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="Email Address *"
                  className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
                <input
                  value={leadCity}
                  onChange={(e) => setLeadCity(e.target.value)}
                  placeholder="City (Optional)"
                  className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <button
                type="submit"
                disabled={addingLeads}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add Lead
              </button>
            </form>

            <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-[#101828]">Bulk Add Multiple Leads (One per line)</p>
              <textarea
                rows={4}
                value={bulkLeadsText}
                onChange={(e) => setBulkLeadsText(e.target.value)}
                placeholder={'Rahul Sharma, rahul@gmail.com, Firozabad\nPriya Verma <priya@gmail.com>\namit.chess@gmail.com'}
                className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[11px] text-[#101828]"
              />
              <button
                type="button"
                disabled={addingLeads || !bulkLeadsText.trim()}
                onClick={handleBulkAddLeads}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-1.5 font-semibold text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-50"
              >
                <Users className="h-3.5 w-3.5" /> {addingLeads ? 'Adding Leads...' : 'Add Multiple Leads'}
              </button>
            </div>

            {/* Saved Leads List */}
            <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#101828]">
                  Saved Leads ({leads.length})
                  {selectedLeadIds.length > 0 && ` • ${selectedLeadIds.length} selected`}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedLeadIds(
                        selectedLeadIds.length === filteredLeads.length
                          ? []
                          : filteredLeads.map((l) => l.id)
                      )
                    }
                    className="text-[11px] font-semibold text-[#475467] hover:text-[#101828]"
                  >
                    {selectedLeadIds.length === filteredLeads.length && filteredLeads.length > 0
                      ? 'Clear Selection'
                      : 'Select All'}
                  </button>
                  <input
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Search leads..."
                    className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1 text-[11px] text-[#101828]"
                  />
                </div>
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {filteredLeads.length === 0 ? (
                  <p className="py-4 text-center text-[#667085]">No leads saved yet.</p>
                ) : (
                  filteredLeads.map((lead) => {
                    const checked = selectedLeadIds.includes(lead.id);
                    return (
                      <div
                        key={lead.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedLeadIds((prev) =>
                                e.target.checked
                                  ? [...prev, lead.id]
                                  : prev.filter((x) => x !== lead.id)
                              )
                            }
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#101828]">{lead.name}</p>
                            <p className="truncate text-[11px] text-[#667085]">
                              {lead.email}
                              {lead.city ? ` • ${lead.city}` : ''}
                            </p>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLead(lead.id)}
                          className="rounded p-1 text-[#667085] hover:bg-rose-50 hover:text-rose-700"
                          title="Delete lead"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Premade Tournament Email + Image Composer */}
          <form onSubmit={handleSendToLeads} className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold text-[#101828]">
                <Sparkles className="h-4 w-4 text-[#d4af37]" />
                Premade Tournament Email &amp; Poster
              </p>
              <button
                type="button"
                onClick={() => handleApplyTournamentTemplate(promoTournamentId)}
                className="text-[11px] font-semibold text-amber-700 hover:text-amber-700"
              >
                Reset Premade Template
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475467]">
                Select Tournament (Auto-fills Info &amp; Poster)
              </label>
              <select
                value={promoTournamentId}
                onChange={(e) => handleApplyTournamentTemplate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="">General CKC Tournament Template</option>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475467]">
                Tournament Image / Poster URL (Included in Email)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  value={promoImageUrl}
                  onChange={(e) => setPromoImageUrl(e.target.value)}
                  placeholder="https://www.chessknightclub.in/images/tournament-showcase.jpg"
                  className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[11px] text-[#101828]"
                />
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingImage ? '...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingImage(true);
                      try {
                        const dataUrl = await readFileAsDataUrl(file);
                        const up = await ckcService.adminApi.uploadCmsImage('email-promo', dataUrl);
                        setPromoImageUrl(up.url);
                        onToast('Tournament email poster uploaded.');
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Failed to upload image.');
                      } finally {
                        setUploadingImage(false);
                      }
                    }}
                  />
                </label>
              </div>
              {promoImageUrl && (
                <div className="mt-2 overflow-hidden rounded-xl border border-[#EAECF0] bg-[#F9FAFB]">
                  <img src={promoImageUrl} alt="Tournament Email Poster" className="h-32 w-full object-cover" />
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475467]">Email Subject</label>
              <input
                required
                value={promoSubject}
                onChange={(e) => setPromoSubject(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475467]">
                Tournament Details Body (Supports {'{{player_name}}'})
              </label>
              <textarea
                rows={6}
                required
                value={promoBody}
                onChange={(e) => setPromoBody(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <button
              type="submit"
              disabled={sendingPromo || leads.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#6D4AFF] px-5 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingPromo
                ? 'Sending via Email Center...'
                : selectedLeadIds.length > 0
                  ? `Send Tournament Email to ${selectedLeadIds.length} Selected Lead(s)`
                  : `Send Tournament Email to All ${leads.length} Lead(s)`}
            </button>
          </form>
        </div>
      </div>

      {/* Partnership & Sponsorship Inquiries */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-[#d4af37]" />
          <h3 className="font-display text-sm font-bold text-[#101828]">
            Sponsorship &amp; Institutional Partnership Inquiries ({inquiries.length})
          </h3>
        </div>
        {inquiries.length === 0 ? (
          <p className="mt-4 text-xs text-[#667085]">
            No sponsorship or institutional partnership inquiries yet.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#101828]">
                    {inq.name} {inq.organization ? `(${inq.organization})` : ''}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    {inq.email} • {inq.category}
                  </p>
                  <p className="mt-1 text-[#475467]">{inq.message}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] px-2.5 py-0.5 text-[10px] uppercase text-[#344054]">
                  <CheckCircle2 className="h-3 w-3 text-emerald-700" />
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
