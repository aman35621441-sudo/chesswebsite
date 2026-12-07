import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Globe,
  Lock,
  Medal,
  Plus,
  Printer,
  Trash2,
  Trophy,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { buildOfficialCertificateHtml } from '../../lib/certificateTemplate';
import { AdminPairingsPanel } from './AdminPairingsPanel';
import {
  AdminRegistrationRow,
  ManagedTournament,
  TournamentResultRecord,
} from '../../types/ckc';

interface AdminResultsAwardsViewProps {
  tournaments: ManagedTournament[];
  registrations: AdminRegistrationRow[];
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminResultsAwardsView: React.FC<AdminResultsAwardsViewProps> = ({
  tournaments,
  registrations,
  onToast,
  onError,
}) => {
  const [results, setResults] = useState<TournamentResultRecord[]>([]);
  const [selectedTid, setSelectedTid] = useState<string>(
    tournaments[0]?.id ?? 'mind-masters-open-s2'
  );
  const [selectedCatKey, setSelectedCatKey] = useState<string>('open');
  const [mode, setMode] = useState<'results' | 'pairings'>('results');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    registrationId: '',
    playerName: '',
    ckcPlayerId: '',
    rankPosition: '1',
    scorePoints: '',
    cashPrizeInr: '',
    awardTitle: '',
    notes: '',
  });

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTid) ?? tournaments[0] ?? null,
    [tournaments, selectedTid]
  );

  const activeCategories = useMemo(
    () => activeTournament?.categories ?? [],
    [activeTournament]
  );

  useEffect(() => {
    if (
      activeCategories.length > 0 &&
      !activeCategories.some((c) => c.categoryKey === selectedCatKey)
    ) {
      setSelectedCatKey(activeCategories[0].categoryKey);
    }
  }, [activeCategories, selectedCatKey]);

  const loadResults = useCallback(async () => {
    try {
      const list = await ckcService.adminApi.getTournamentResults(selectedTid);
      setResults(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load tournament results.');
    }
  }, [onError, selectedTid]);

  useEffect(() => {
    void loadResults();
  }, [loadResults]);

  const categoryResults = useMemo(
    () =>
      results
        .filter((r) => r.category_key === selectedCatKey)
        .sort((a, b) => a.rank_position - b.rank_position),
    [results, selectedCatKey]
  );

  const categoryRegistrations = useMemo(
    () =>
      registrations.filter(
        (r) =>
          r.tournament_id === selectedTid &&
          r.category_id === selectedCatKey &&
          r.payment_status !== 'cancelled'
      ),
    [registrations, selectedTid, selectedCatKey]
  );

  const isPublished =
    categoryResults.length > 0 && categoryResults.every((r) => Boolean(r.is_published));

  const currentCatMeta = activeCategories.find((c) => c.categoryKey === selectedCatKey);

  const handleSelectRegistration = (regId: string) => {
    const reg = categoryRegistrations.find((r) => r.id === regId);
    if (!reg) {
      setForm((f) => ({ ...f, registrationId: '' }));
      return;
    }
    setForm((f) => ({
      ...f,
      registrationId: reg.id,
      playerName: reg.player_name,
      ckcPlayerId: reg.ckc_player_id ?? '',
    }));
  };

  const handleSaveRank = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    const rank = Number(form.rankPosition);
    if (!Number.isInteger(rank) || rank < 1) {
      onError('Rank position must be a positive whole number.');
      return;
    }
    if (form.playerName.trim().length < 2) {
      onError('Player name is required.');
      return;
    }

    setBusy(true);
    try {
      await ckcService.adminApi.upsertTournamentResult({
        tournamentId: selectedTid,
        categoryKey: selectedCatKey,
        registrationId: form.registrationId || null,
        ckcPlayerId: form.ckcPlayerId.trim() || null,
        playerName: form.playerName.trim(),
        rankPosition: rank,
        scorePoints: form.scorePoints.trim() || undefined,
        cashPrizeInr: form.cashPrizeInr ? Number(form.cashPrizeInr) : undefined,
        awardTitle: form.awardTitle.trim() || undefined,
        notes: form.notes.trim() || undefined,
      });
      setForm({
        registrationId: '',
        playerName: '',
        ckcPlayerId: '',
        rankPosition: String(rank + 1),
        scorePoints: '',
        cashPrizeInr: '',
        awardTitle: '',
        notes: '',
      });
      onToast(`Saved Rank #${rank} to draft results.`);
      await loadResults();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to record winner rank.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (nextPublish: boolean) => {
    setBusy(true);
    onError('');
    try {
      const res = await ckcService.adminApi.publishCategoryResults({
        tournamentId: selectedTid,
        categoryKey: selectedCatKey,
        isPublished: nextPublish,
      });
      onToast(
        nextPublish
          ? `Published ${res.count} ranked result(s) to the live tournament page!`
          : `Unpublished category results back to draft.`
      );
      await loadResults();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to toggle publication.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRank = async (row: TournamentResultRecord) => {
    if (Boolean(row.is_published)) {
      onError('Safeguard: Unpublish this category before deleting a published result.');
      return;
    }
    if (!window.confirm(`Delete Rank #${row.rank_position} (${row.player_name})?`)) {
      return;
    }
    setBusy(true);
    try {
      await ckcService.adminApi.deleteTournamentResult(row.id);
      onToast('Deleted draft result entry.');
      await loadResults();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete result.');
    } finally {
      setBusy(false);
    }
  };

  const openCertificateWindow = (row: TournamentResultRecord) => {
    const win = window.open('', '_blank', 'width=1180,height=840');
    if (!win) {
      onError('Popup blocked. Please allow popups to print or save official certificates.');
      return;
    }
    const tournamentTitle = activeTournament?.title
      ? `${activeTournament.title}${activeTournament.seasonLabel ? ` — ${activeTournament.seasonLabel}` : ''}`
      : 'Mind Masters Open Chess Tournament';
    const catName = currentCatMeta?.name ?? row.category_key.toUpperCase();
    const html = buildOfficialCertificateHtml({
      certificateCode: row.certificate_code,
      playerName: row.player_name,
      ckcPlayerId: row.ckc_player_id,
      tournamentTitle,
      categoryName: catName,
      tournamentDate: activeTournament?.startDateLabel || undefined,
      rankPosition: row.rank_position,
      awardTitle: row.award_title,
      scorePoints: row.score_points,
      cashPrizeInr: row.cash_prize_inr,
      variant: row.rank_position && row.rank_position <= 3 ? 'winner' : 'achievement',
      origin: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#101828]">
            Results, Winners &amp; Top-10 Certificates
          </h3>
          <p className="text-xs text-[#667085]">
            Top 3 receive Cash Prize + Medal + Certificate; Ranks 4th–10th receive Medal + Certificate. Review drafts before publishing live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[#EAECF0] bg-[#F9FAFB] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('pairings')}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                mode === 'pairings' ? 'bg-[#6D4AFF] text-white' : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Pairings &amp; Rounds
            </button>
            <button
              type="button"
              onClick={() => setMode('results')}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                mode === 'results' ? 'bg-[#6D4AFF] text-white' : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Winners &amp; Certificates
            </button>
          </div>

          {mode === 'results' && (
            <>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-id text-[10px] font-semibold uppercase ${
                  isPublished
                    ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                    : 'border-amber-400/40 bg-amber-50 text-amber-700'
                }`}
              >
                {isPublished ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {isPublished ? 'Category Published Live' : 'Draft Mode (Hidden from Public)'}
              </span>

              <button
                type="button"
                disabled={busy || categoryResults.length === 0}
                onClick={() => void handleTogglePublish(!isPublished)}
                className="rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
              >
                {isPublished ? 'Unpublish to Draft' : 'Publish Category Results'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tournament & Category Selector */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center gap-3 rounded-xl p-4 text-xs">
        <div className="min-w-[240px] flex-1">
          <label className="block font-mono-id text-[10px] uppercase text-[#667085]">
            Tournament
          </label>
          <select
            value={selectedTid}
            onChange={(e) => setSelectedTid(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[200px]">
          <label className="block font-mono-id text-[10px] uppercase text-[#667085]">
            Category
          </label>
          <select
            value={selectedCatKey}
            onChange={(e) => setSelectedCatKey(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          >
            {activeCategories.map((c) => (
              <option key={c.categoryKey} value={c.categoryKey}>
                {c.name} (1st ₹{c.firstPrizeInr} / 2nd ₹{c.secondPrizeInr} / 3rd ₹{c.thirdPrizeInr})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add / Update Ranked Entry Form */}
      {mode === 'pairings' ? (
        <AdminPairingsPanel
          tournamentId={selectedTid}
          categoryKey={selectedCatKey}
          onSyncComplete={async () => {
            await loadResults();
            setMode('results');
          }}
          onToast={onToast}
          onError={onError}
        />
      ) : (
        <>
      <form
        onSubmit={(e) => void handleSaveRank(e)}
        className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#101828]" />
          <h4 className="font-display text-sm font-bold text-[#101828]">
            Assign Winner Rank ({currentCatMeta?.name ?? selectedCatKey})
          </h4>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block font-semibold text-[#344054]">Pick Registered Player</label>
            <select
              value={form.registrationId}
              onChange={(e) => handleSelectRegistration(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            >
              <option value="">-- Enter Manually or Pick --</option>
              {categoryRegistrations.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  {reg.player_name} ({reg.ckc_player_id || reg.payment_status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">Player Name *</label>
            <input
              required
              value={form.playerName}
              onChange={(e) => setForm({ ...form, playerName: e.target.value })}
              placeholder="Winner full name"
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">CKC Player ID</label>
            <input
              value={form.ckcPlayerId}
              onChange={(e) => setForm({ ...form, ckcPlayerId: e.target.value.toUpperCase() })}
              placeholder="CKC-2026-000001"
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">Rank Position *</label>
            <input
              type="number"
              min="1"
              required
              value={form.rankPosition}
              onChange={(e) => setForm({ ...form, rankPosition: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block font-semibold text-[#344054]">Score / Points (Optional)</label>
            <input
              value={form.scorePoints}
              onChange={(e) => setForm({ ...form, scorePoints: e.target.value })}
              placeholder="e.g. 6.5 / 7"
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">
              Cash Prize Override (₹, auto-computed for Top 3)
            </label>
            <input
              type="number"
              min="0"
              value={form.cashPrizeInr}
              onChange={(e) => setForm({ ...form, cashPrizeInr: e.target.value })}
              placeholder="Leave blank for category default"
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">Award Title Override</label>
            <input
              value={form.awardTitle}
              onChange={(e) => setForm({ ...form, awardTitle: e.target.value })}
              placeholder="Auto-fills Medal + Certificate / Top-3 Cash"
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-5 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {busy ? 'Saving...' : 'Save Ranked Winner / Award'}
        </button>
      </form>

      {/* Standings & Certificates Table */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase text-[#667085]">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Player &amp; CKC ID</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Award &amp; Cash Prize</th>
              <th className="px-4 py-3">Certificate Code</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
            {categoryResults.map((row) => (
              <tr key={row.id} className="hover:bg-white/[0.03]">
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 font-mono-id font-bold text-[#101828]">
                    {row.rank_position <= 3 ? (
                      <Trophy className="h-3 w-3 text-[#101828]" />
                    ) : row.rank_position <= 10 ? (
                      <Medal className="h-3 w-3 text-[#475467]" />
                    ) : (
                      <Award className="h-3 w-3 text-[#667085]" />
                    )}
                    #{row.rank_position}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#101828]">{row.player_name}</p>
                  <p className="font-mono-id text-[10px] text-[#667085]">
                    {row.ckc_player_id || 'Unlinked participant'}
                  </p>
                </td>
                <td className="px-4 py-3 font-mono-id">{row.score_points || '—'}</td>
                <td className="px-4 py-3">
                  <p className="font-medium text-[#101828]">{row.award_title}</p>
                  {row.cash_prize_inr > 0 && (
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Cash Prize: ₹{row.cash_prize_inr.toLocaleString('en-IN')}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-mono-id text-[11px] text-[#344054]">
                    {row.certificate_code}
                  </p>
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 font-mono-id text-[9px] uppercase ${
                      row.is_published ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {row.is_published && <CheckCircle2 className="h-2.5 w-2.5" />}
                    {row.is_published ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCertificateWindow(row)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      <Printer className="h-3 w-3" />
                      Certificate
                    </button>
                    <button
                      type="button"
                      disabled={busy || Boolean(row.is_published)}
                      onClick={() => void handleDeleteRank(row)}
                      className={`rounded-full border p-1.5 ${
                        row.is_published
                          ? 'cursor-not-allowed border-[#EAECF0] text-zinc-600'
                          : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                      }`}
                      title={
                        row.is_published
                          ? 'Unpublish category results before deleting'
                          : 'Delete draft rank'
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {categoryResults.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#667085]">
                  No winners or merit ranks recorded for this category yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
};
