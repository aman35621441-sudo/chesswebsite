import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  TournamentIncidentRecord,
  TournamentPairingRecord,
  TournamentRoundRecord,
  TournamentStandingRow,
} from '../../types/ckc';

interface AdminPairingsPanelProps {
  tournamentId: string;
  categoryKey: string;
  onSyncComplete: () => Promise<void>;
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

const RESULT_OPTIONS: Array<{
  value: '1-0' | '0.5-0.5' | '0-1' | '1-0F' | '0-1F';
  label: string;
}> = [
  { value: '1-0', label: '1-0' },
  { value: '0.5-0.5', label: '½-½' },
  { value: '0-1', label: '0-1' },
  { value: '1-0F', label: '1-0F' },
  { value: '0-1F', label: '0-1F' },
];

export const AdminPairingsPanel: React.FC<AdminPairingsPanelProps> = ({
  tournamentId,
  categoryKey,
  onSyncComplete,
  onToast,
  onError,
}) => {
  const [rounds, setRounds] = useState<TournamentRoundRecord[]>([]);
  const [pairings, setPairings] = useState<TournamentPairingRecord[]>([]);
  const [standings, setStandings] = useState<TournamentStandingRow[]>([]);
  const [selectedRoundId, setSelectedRoundId] = useState<string>('');
  const [format, setFormat] = useState<'swiss' | 'round_robin' | 'knockout'>('swiss');
  const [busy, setBusy] = useState(false);
  const [incidents, setIncidents] = useState<TournamentIncidentRecord[]>([]);
  const [incForm, setIncForm] = useState({
    incidentType: 'protest' as TournamentIncidentRecord['incident_type'],
    roundNumber: '',
    boardNumber: '',
    playerName: '',
    description: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [res, incRes] = await Promise.all([
        ckcService.adminApi.getTournamentRounds(tournamentId, categoryKey),
        ckcService.adminApi.getTournamentIncidents(tournamentId),
      ]);
      setRounds(res.rounds);
      setPairings(res.pairings);
      setStandings(res.standings);
      setIncidents(incRes.incidents);
      if (res.rounds.length > 0) {
        setSelectedRoundId((prev) =>
          res.rounds.some((r) => r.id === prev)
            ? prev
            : res.rounds[res.rounds.length - 1].id
        );
      } else {
        setSelectedRoundId('');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load rounds and pairings.');
    }
  }, [tournamentId, categoryKey, onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeRound = useMemo(
    () => rounds.find((r) => r.id === selectedRoundId) ?? rounds[rounds.length - 1] ?? null,
    [rounds, selectedRoundId]
  );

  const activePairings = useMemo(
    () =>
      activeRound
        ? pairings
            .filter((p) => p.round_id === activeRound.id)
            .sort((a, b) => a.board_number - b.board_number)
        : [],
    [pairings, activeRound]
  );

  const handleGenerateRound = async () => {
    setBusy(true);
    onError('');
    try {
      const res = await ckcService.adminApi.generateTournamentRound(tournamentId, {
        categoryKey,
        format,
      });
      onToast(
        `Generated Round ${res.round.round_number} (${format.replace('_', ' ')}) with ${res.pairings.length} board(s).`
      );
      await loadData();
      setSelectedRoundId(res.round.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate round pairings.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetResult = async (
    pairing: TournamentPairingRecord,
    result: '1-0' | '0.5-0.5' | '0-1' | '1-0F' | '0-1F'
  ) => {
    setBusy(true);
    onError('');
    try {
      await ckcService.adminApi.updatePairingResult(pairing.id, { result });
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update board result.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (round: TournamentRoundRecord) => {
    setBusy(true);
    onError('');
    try {
      const next = !Boolean(round.is_published);
      await ckcService.adminApi.publishTournamentRound(round.id, next);
      onToast(
        next
          ? `Round ${round.round_number} published live to website & Player Portal.`
          : `Round ${round.round_number} reverted to draft.`
      );
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update round publish state.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRound = async (round: TournamentRoundRecord) => {
    if (!window.confirm(`Delete draft Round ${round.round_number} and all its board pairings?`)) {
      return;
    }
    setBusy(true);
    onError('');
    try {
      await ckcService.adminApi.deleteTournamentRound(round.id);
      onToast(`Deleted Round ${round.round_number}.`);
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete round.');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncToResults = async () => {
    setBusy(true);
    onError('');
    try {
      const res = await ckcService.adminApi.syncStandingsToResults(tournamentId, categoryKey);
      onToast(`Synced top ${res.syncedCount} standings into Final Winners & Certificates (draft).`);
      await onSyncComplete();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to sync standings.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Round Generation Bar */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-end justify-between gap-3 rounded-2xl p-4 text-xs">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-[#667085]">
              Pairing Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'swiss' | 'round_robin' | 'knockout')}
              className="mt-1 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            >
              <option value="swiss">Swiss System (Tie-breaks + Colour Balance)</option>
              <option value="round_robin">Round Robin (Berger Rotation)</option>
              <option value="knockout">Knockout / Elimination</option>
            </select>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerateRound()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Generate Round {rounds.length + 1}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <button
          type="button"
          disabled={busy || standings.length === 0}
          onClick={() => void handleSyncToResults()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-40"
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          Sync Top-10 Standings to Winners &amp; Certificates
        </button>
      </div>

      {/* Round Selector Tabs */}
      {rounds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {rounds.map((r) => {
              const active = activeRound?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoundId(r.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#6D4AFF] bg-[#6D4AFF] text-white'
                      : 'border-[#EAECF0] bg-white text-[#344054] hover:border-[#D0D5DD]'
                  }`}
                >
                  <span>Round {r.round_number}</span>
                  <span className="font-mono-id text-[10px] uppercase opacity-75">
                    ({r.status})
                  </span>
                </button>
              );
            })}
          </div>

          {activeRound && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTogglePublish(activeRound)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                  Boolean(activeRound.is_published)
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-[#EAECF0] bg-[#F9FAFB] text-[#101828] hover:bg-[#F2F4F7]'
                }`}
              >
                {Boolean(activeRound.is_published) ? (
                  <>
                    <Globe className="h-3.5 w-3.5" />
                    Published Live (Unpublish)
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Draft (Publish Round)
                  </>
                )}
              </button>
              {!Boolean(activeRound.is_published) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteRound(activeRound)}
                  className="rounded-full border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                  title="Delete draft round"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Board Pairings Table */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <div className="border-b border-[#EAECF0] px-4 py-3 text-xs font-semibold text-[#101828]">
          {activeRound
            ? `Round ${activeRound.round_number} Board Pairings (${activeRound.format.replace('_', ' ').toUpperCase()})`
            : 'No rounds generated yet'}
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-white/[0.03] text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
            <tr>
              <th className="px-4 py-3">Board</th>
              <th className="px-4 py-3">White</th>
              <th className="px-4 py-3">Black</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3 text-right">Score Entry</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {activePairings.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#667085]">
                  Generate Round 1 above to pair active confirmed players in {categoryKey.toUpperCase()}.
                </td>
              </tr>
            ) : (
              activePairings.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-mono-id font-bold text-[#101828]">
                    #{p.board_number}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#101828]">{p.white_player_name}</p>
                    <p className="font-mono-id text-[10px] text-[#667085]">
                      {p.white_ckc_id || 'Guest'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {Boolean(p.is_bye) || !p.black_player_name ? (
                      <span className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 font-mono-id text-[10px] text-[#344054]">
                        BYE (+1.0)
                      </span>
                    ) : (
                      <>
                        <p className="font-semibold text-[#101828]">{p.black_player_name}</p>
                        <p className="font-mono-id text-[10px] text-[#667085]">
                          {p.black_ckc_id || 'Guest'}
                        </p>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono-id font-bold text-[#101828]">
                    {p.result}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {Boolean(p.is_bye) ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#667085]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Auto Bye
                      </span>
                    ) : (
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        {RESULT_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSetResult(p, opt.value)}
                            className={`rounded-lg border px-2 py-1 font-mono-id text-[11px] font-semibold transition-colors ${
                              p.result === opt.value
                                ? 'border-[#6D4AFF] bg-[#6D4AFF] text-white'
                                : 'border-[#EAECF0] bg-[#F9FAFB] text-[#344054] hover:border-[#D0D5DD]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Live Standings & Tie-Breaks */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#EAECF0] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#101828]">
            <Trophy className="h-4 w-4" />
            <span>Live Standings &amp; Tie-Breaks ({categoryKey.toUpperCase()})</span>
          </div>
          <span className="font-mono-id text-[10px] text-[#667085]">
            BH = Buchholz • BH-C1 = Buchholz Cut-1 • SB = Sonneborn-Berger
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-white/[0.03] text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Player</th>
              <th className="px-4 py-3">Pld</th>
              <th className="px-4 py-3">W-D-L</th>
              <th className="px-4 py-3">Pts</th>
              <th className="px-4 py-3">BH</th>
              <th className="px-4 py-3">BH-C1</th>
              <th className="px-4 py-3">SB</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {standings.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-[#667085]">
                  No active players in this category yet.
                </td>
              </tr>
            ) : (
              standings.map((s) => (
                <tr key={s.registrationId} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5 font-mono-id font-bold text-[#101828]">
                    #{s.rank}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-[#101828]">{s.playerName}</span>{' '}
                    <span className="font-mono-id text-[10px] text-[#667085]">
                      {s.ckcPlayerId || ''}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono-id text-[#475467]">{s.played}</td>
                  <td className="px-4 py-2.5 font-mono-id text-[#475467]">
                    {s.wins}-{s.draws}-{s.losses}
                  </td>
                  <td className="px-4 py-2.5 font-mono-id font-bold text-[#101828]">
                    {s.points}
                  </td>
                  <td className="px-4 py-2.5 font-mono-id text-[#475467]">{s.buchholz}</td>
                  <td className="px-4 py-2.5 font-mono-id text-[#475467]">{s.buchholzCut1}</td>
                  <td className="px-4 py-2.5 font-mono-id text-[#475467]">
                    {s.sonnebornBerger}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Arbiter Incidents & Protests Log */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-[#101828]">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <span>Arbiter Incidents, Protests &amp; Withdrawals</span>
          </div>
          <span className="font-mono-id text-[10px] text-[#667085]">
            {incidents.length} recorded
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!incForm.description.trim()) return;
            setBusy(true);
            onError('');
            try {
              await ckcService.adminApi.createTournamentIncident(tournamentId, {
                categoryKey,
                incidentType: incForm.incidentType,
                roundNumber: incForm.roundNumber ? Number(incForm.roundNumber) : undefined,
                boardNumber: incForm.boardNumber ? Number(incForm.boardNumber) : undefined,
                playerName: incForm.playerName.trim() || undefined,
                description: incForm.description.trim(),
              });
              setIncForm({
                incidentType: 'protest',
                roundNumber: '',
                boardNumber: '',
                playerName: '',
                description: '',
              });
              onToast('Arbiter incident logged.');
              await loadData();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Failed to log incident.');
            } finally {
              setBusy(false);
            }
          }}
          className="grid gap-2.5 sm:grid-cols-6"
        >
          <select
            value={incForm.incidentType}
            onChange={(e) =>
              setIncForm((p) => ({
                ...p,
                incidentType: e.target.value as TournamentIncidentRecord['incident_type'],
              }))
            }
            className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-2 text-[#101828]"
          >
            <option value="protest">Protest</option>
            <option value="fair_play">Fair Play</option>
            <option value="clock_dispute">Clock Dispute</option>
            <option value="late_arrival">Late Arrival</option>
            <option value="withdrawal">Withdrawal</option>
            <option value="equipment">Equipment</option>
          </select>
          <input
            type="number"
            min={1}
            placeholder="Rnd #"
            value={incForm.roundNumber}
            onChange={(e) => setIncForm((p) => ({ ...p, roundNumber: e.target.value }))}
            className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-2 text-[#101828]"
          />
          <input
            type="number"
            min={1}
            placeholder="Bd #"
            value={incForm.boardNumber}
            onChange={(e) => setIncForm((p) => ({ ...p, boardNumber: e.target.value }))}
            className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-2 text-[#101828]"
          />
          <input
            type="text"
            placeholder="Player Name"
            value={incForm.playerName}
            onChange={(e) => setIncForm((p) => ({ ...p, playerName: e.target.value }))}
            className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-2 text-[#101828]"
          />
          <input
            type="text"
            required
            placeholder="Incident / protest details..."
            value={incForm.description}
            onChange={(e) => setIncForm((p) => ({ ...p, description: e.target.value }))}
            className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-2 text-[#101828] sm:col-span-2"
          />
          <button
            type="submit"
            disabled={busy || !incForm.description.trim()}
            className="rounded-full bg-[#6D4AFF] px-4 py-2 font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50 sm:col-span-6 sm:w-fit"
          >
            Log Arbiter Incident
          </button>
        </form>

        {incidents.length > 0 && (
          <div className="space-y-2">
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3"
              >
                <div>
                  <p className="font-semibold text-[#101828]">
                    [{inc.incident_type.toUpperCase()}] {inc.player_name || 'General'}{' '}
                    {inc.round_number ? `• R${inc.round_number}` : ''}
                    {inc.board_number ? ` Bd#${inc.board_number}` : ''}
                  </p>
                  <p className="text-[#475467]">{inc.description}</p>
                  {inc.resolution && (
                    <p className="text-[11px] text-emerald-700">Resolution: {inc.resolution}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 font-mono-id text-[10px] uppercase text-[#101828]">
                    {inc.status}
                  </span>
                  {inc.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const resText = window.prompt('Enter arbiter resolution note:', inc.resolution ?? 'Resolved by Chief Arbiter');
                        if (resText === null) return;
                        setBusy(true);
                        try {
                          await ckcService.adminApi.updateTournamentIncident(inc.id, {
                            status: 'resolved',
                            resolution: resText,
                          });
                          await loadData();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="rounded-full border border-emerald-400/35 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
