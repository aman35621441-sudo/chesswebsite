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
          <h3 className="font-display text-xl font-bold text-white">
            Results, Winners &amp; Top-10 Certificates
          </h3>
          <p className="text-xs text-zinc-400">
            Top 3 receive Cash Prize + Medal + Certificate; Ranks 4th–10th receive Medal + Certificate. Review drafts before publishing live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-white/15 bg-black/50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('pairings')}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                mode === 'pairings' ? 'bg-white text-black' : 'text-zinc-300 hover:text-white'
              }`}
            >
              Pairings &amp; Rounds
            </button>
            <button
              type="button"
              onClick={() => setMode('results')}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                mode === 'results' ? 'bg-white text-black' : 'text-zinc-300 hover:text-white'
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
                    ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200'
                    : 'border-amber-400/40 bg-amber-950/40 text-amber-200'
                }`}
              >
                {isPublished ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {isPublished ? 'Category Published Live' : 'Draft Mode (Hidden from Public)'}
              </span>

              <button
                type="button"
                disabled={busy || categoryResults.length === 0}
                onClick={() => void handleTogglePublish(!isPublished)}
                className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
              >
                {isPublished ? 'Unpublish to Draft' : 'Publish Category Results'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tournament & Category Selector */}
      <div className="liquid-glass flex flex-wrap items-center gap-3 rounded-xl p-4 text-xs">
        <div className="min-w-[240px] flex-1">
          <label className="block font-mono-id text-[10px] uppercase text-zinc-400">
            Tournament
          </label>
          <select
            value={selectedTid}
            onChange={(e) => setSelectedTid(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-white"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[200px]">
          <label className="block font-mono-id text-[10px] uppercase text-zinc-400">
            Category
          </label>
          <select
            value={selectedCatKey}
            onChange={(e) => setSelectedCatKey(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-white"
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
        className="liquid-glass rounded-2xl p-5 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-white" />
          <h4 className="font-display text-sm font-bold text-white">
            Assign Winner Rank ({currentCatMeta?.name ?? selectedCatKey})
          </h4>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block font-semibold text-zinc-200">Pick Registered Player</label>
            <select
              value={form.registrationId}
              onChange={(e) => handleSelectRegistration(e.target.value)}
              className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-white"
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
            <label className="block font-semibold text-zinc-200">Player Name *</label>
            <input
              required
              value={form.playerName}
              onChange={(e) => setForm({ ...form, playerName: e.target.value })}
              placeholder="Winner full name"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">CKC Player ID</label>
            <input
              value={form.ckcPlayerId}
              onChange={(e) => setForm({ ...form, ckcPlayerId: e.target.value.toUpperCase() })}
              placeholder="CKC-2026-000001"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono-id text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">Rank Position *</label>
            <input
              type="number"
              min="1"
              required
              value={form.rankPosition}
              onChange={(e) => setForm({ ...form, rankPosition: e.target.value })}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block font-semibold text-zinc-200">Score / Points (Optional)</label>
            <input
              value={form.scorePoints}
              onChange={(e) => setForm({ ...form, scorePoints: e.target.value })}
              placeholder="e.g. 6.5 / 7"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">
              Cash Prize Override (₹, auto-computed for Top 3)
            </label>
            <input
              type="number"
              min="0"
              value={form.cashPrizeInr}
              onChange={(e) => setForm({ ...form, cashPrizeInr: e.target.value })}
              placeholder="Leave blank for category default"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">Award Title Override</label>
            <input
              value={form.awardTitle}
              onChange={(e) => setForm({ ...form, awardTitle: e.target.value })}
              placeholder="Auto-fills Medal + Certificate / Top-3 Cash"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {busy ? 'Saving...' : 'Save Ranked Winner / Award'}
        </button>
      </form>

      {/* Standings & Certificates Table */}
      <div className="liquid-glass overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 bg-black/40 font-mono-id text-[10px] uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Player &amp; CKC ID</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Award &amp; Cash Prize</th>
              <th className="px-4 py-3">Certificate Code</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10 text-zinc-200">
            {categoryResults.map((row) => (
              <tr key={row.id} className="hover:bg-white/[0.03]">
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 font-mono-id font-bold text-white">
                    {row.rank_position <= 3 ? (
                      <Trophy className="h-3 w-3 text-white" />
                    ) : row.rank_position <= 10 ? (
                      <Medal className="h-3 w-3 text-zinc-300" />
                    ) : (
                      <Award className="h-3 w-3 text-zinc-400" />
                    )}
                    #{row.rank_position}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-white">{row.player_name}</p>
                  <p className="font-mono-id text-[10px] text-zinc-400">
                    {row.ckc_player_id || 'Unlinked participant'}
                  </p>
                </td>
                <td className="px-4 py-3 font-mono-id">{row.score_points || '—'}</td>
                <td className="px-4 py-3">
                  <p className="font-medium text-white">{row.award_title}</p>
                  {row.cash_prize_inr > 0 && (
                    <p className="text-[11px] font-semibold text-emerald-300">
                      Cash Prize: ₹{row.cash_prize_inr.toLocaleString('en-IN')}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-mono-id text-[11px] text-zinc-200">
                    {row.certificate_code}
                  </p>
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 font-mono-id text-[9px] uppercase ${
                      row.is_published ? 'text-emerald-300' : 'text-amber-300'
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
                      className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-white hover:border-white/50"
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
                          ? 'cursor-not-allowed border-white/10 text-zinc-600'
                          : 'border-rose-500/35 text-rose-300 hover:bg-rose-950/50'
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
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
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
