import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Grid,
  List,
  Lock,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { ManagedTournament, PlayerProfile } from '../../types/ckc';
import { buildPrintableTableQrHtml } from '../../lib/tableCardPrintTemplate';

type ArbiterTab =
  | 'overview'
  | 'participants'
  | 'config'
  | 'rounds'
  | 'seating'
  | 'standings'
  | 'arbiters'
  | 'incidents'
  | 'finalise';

interface AdminArbiterCentreViewProps {
  tournament: ManagedTournament;
  onBack: () => void;
  onRefreshParent: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminArbiterCentreView: React.FC<AdminArbiterCentreViewProps> = ({
  tournament,
  onBack,
  onRefreshParent,
  onToast,
  onError,
}) => {
  const defaultCat = tournament.categories[0]?.categoryKey ?? 'open';
  const [categoryKey, setCategoryKey] = useState(defaultCat);
  const [activeTab, setActiveTab] = useState<ArbiterTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [data, setData] = useState<Awaited<
    ReturnType<typeof ckcService.adminApi.getArbiterCentre>
  > | null>(null);
  const [staffList, setStaffList] = useState<PlayerProfile[]>([]);

  // Config draft
  const [cfgFormat, setCfgFormat] = useState<'swiss' | 'round_robin' | 'knockout'>('swiss');
  const [cfgRounds, setCfgRounds] = useState(5);
  const [cfgLateEntry, setCfgLateEntry] = useState(false);
  const [cfgOverrideReason, setCfgOverrideReason] = useState('');

  // Tables generator
  const [tableGenCount, setTableGenCount] = useState(20);
  const [tableGenZone, setTableGenZone] = useState('Main Playing Hall');
  const [tableGenPrefix, setTableGenPrefix] = useState('Table');
  const [seatingViewMode, setSeatingViewMode] = useState<'grid' | 'list'>('grid');

  // Arbiter assign form
  const [arbEmail, setArbEmail] = useState('');
  const [arbRole, setArbRole] = useState<
    'chief_arbiter' | 'deputy_chief_arbiter' | 'sector_arbiter' | 'floor_official'
  >('sector_arbiter');
  const [arbBoards, setArbBoards] = useState({ from: 1, to: 10 });

  // Incident form
  const [incRound, setIncRound] = useState(1);
  const [incBoard, setIncBoard] = useState(1);
  const [incPlayer, setIncPlayer] = useState('');
  const [incType, setIncType] = useState('protest');
  const [incDesc, setIncDesc] = useState('');

  // Finalise
  const [finalNotes, setFinalNotes] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [ws, team] = await Promise.all([
        ckcService.adminApi.getArbiterCentre(tournament.id, categoryKey),
        ckcService.adminApi.getTeamMembers().catch(() => [] as PlayerProfile[]),
      ]);
      setData(ws);
      setStaffList(team);
      setCfgFormat(ws.rulesConfig.pairingFormat);
      setCfgRounds(ws.rulesConfig.totalRounds);
      setCfgLateEntry(ws.rulesConfig.lateEntryAllowed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load Arbiter Control Centre.');
    } finally {
      setLoading(false);
    }
  }, [tournament.id, categoryKey, onError]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const openPrintWindow = (html: string) => {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) {
      onError('Please allow pop-ups to open the printable A4/A5 PDF view.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handlePrintTables = (paperSize: 'a4' | 'a5', subset?: typeof data extends null ? never : NonNullable<typeof data>['tables']) => {
    const list = subset ?? data?.tables ?? [];
    if (list.length === 0) {
      onError('Generate physical tables first before printing QR cards.');
      return;
    }
    const html = buildPrintableTableQrHtml({
      tournamentTitle: tournament.title,
      seasonLabel: tournament.seasonLabel,
      venue: tournament.venue,
      paperSize,
      cards: list.map((t) => ({
        tableNumber: t.tableNumber,
        tableCode: t.tableCode,
        displayLabel: t.displayLabel,
        hallZone: t.hallZone,
        qrPayload: t.qrPayload,
        qrToken: t.qrToken,
        boardCapacity: t.boardCapacity,
      })),
    });
    openPrintWindow(html);
  };

  const handleDownloadStandingsCsv = () => {
    if (!data?.standings?.length) return;
    const header = ['Rank', 'Player', 'CKC ID', 'Played', 'Wins', 'Draws', 'Losses', 'Points', 'Buchholz', 'Cut-1', 'SB'];
    const rows = data.standings.map((s) => [
      s.rank,
      s.playerName,
      s.ckcPlayerId ?? '',
      s.played,
      s.wins,
      s.draws,
      s.losses,
      s.points,
      s.buchholz,
      s.buchholzCut1,
      s.sonnebornBerger,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tournament.id}-${categoryKey}-standings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintStandingsPdf = () => {
    if (!data?.standings?.length) return;
    const rows = data.standings
      .map(
        (s) =>
          `<tr><td>#${s.rank}</td><td><strong>${s.playerName}</strong></td><td>${s.ckcPlayerId ?? 'Guest'}</td><td>${s.played}</td><td>${s.points}</td><td>${s.buchholz}</td><td>${s.sonnebornBerger}</td></tr>`
      )
      .join('');
    openPrintWindow(`<!DOCTYPE html><html><head><title>Standings</title><style>body{font-family:Georgia,serif;padding:24px;color:#171717;background:#F5EFE3}table{width:100%;border-collapse:collapse;background:#fff;margin-top:16px}th,td{border:1px solid #C8A45D;padding:8px 10px;font-size:12px;text-align:left}th{background:#722F37;color:#fff}.btn{padding:8px 16px;background:#171717;color:#C8A45D;border:none;border-radius:999px;font-weight:700;cursor:pointer}@media print{.btn{display:none}}</style></head><body><button class="btn" onclick="window.print()">Print / Save Standings PDF</button><h1>Chess Knight Club — Official Standings</h1><p>${tournament.title} • Category: ${categoryKey.toUpperCase()} • Generated ${new Date().toLocaleString()}</p><table><thead><tr><th>Rank</th><th>Player</th><th>CKC ID</th><th>Played</th><th>Points</th><th>Buchholz</th><th>SB</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  };

  const latestRound = data?.rounds[data.rounds.length - 1] ?? null;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Tournaments
            </button>
            <div>
              <p className="font-mono-id text-[10px] font-bold uppercase tracking-widest text-amber-700">
                Arbiter Control Centre &amp; Smart Hall Seating
              </p>
              <h3 className="font-display text-xl font-bold text-[#101828]">
                {tournament.title} {tournament.seasonLabel ? `• ${tournament.seasonLabel}` : ''}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryKey}
              onChange={(e) => setCategoryKey(e.target.value)}
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs font-semibold"
            >
              {tournament.categories.map((c) => (
                <option key={c.id} value={c.categoryKey} className="bg-[#F9FAFB] text-[#101828]">
                  Category: {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live Desk
            </button>
          </div>
        </div>

        {/* Workspace Tab Navigation */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#EAECF0] pt-3">
          {(
            [
              ['overview', 'Overview'],
              ['participants', 'Participants'],
              ['config', 'Rules & Lock'],
              ['rounds', 'Rounds & Pairings'],
              ['seating', 'Seating Plan & Table QR'],
              ['standings', 'Standings & Export'],
              ['arbiters', 'Arbiters & Duties'],
              ['incidents', 'Incidents / Protests'],
              ['finalise', 'Finalisation'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
                activeTab === id
                  ? 'bg-amber-400 text-black'
                  : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467] hover:text-[#101828]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
          Loading Arbiter Control Centre &amp; Table Seating Plan...
        </div>
      ) : (
        <>
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs">
                  <p className="text-[10px] uppercase text-[#667085]">Eligible / Checked-In</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#101828]">
                    {data.liveStats.eligiblePlayers} / {data.liveStats.checkedInPlayers}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs">
                  <p className="text-[10px] uppercase text-[#667085]">Rounds Generated</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#101828]">
                    {data.liveStats.roundsGenerated} / {data.rulesConfig.totalRounds}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Current Pending: {data.liveStats.pendingResultsCurrentRound} boards
                  </p>
                </div>
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs">
                  <p className="text-[10px] uppercase text-[#667085]">Physical Tables / Seated</p>
                  <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                    {data.liveStats.tablesConfigured} / {data.liveStats.tablesSeatedCurrentRound}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Both Present Ready: {data.liveStats.bothPresentCount} • Flags:{' '}
                    {data.liveStats.flaggedIssuesCount}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs">
                  <p className="text-[10px] uppercase text-[#667085]">Tournament Gate Status</p>
                  <p className="mt-1 flex items-center gap-1.5 font-display text-lg font-bold text-emerald-700">
                    <ShieldCheck className="h-5 w-5" />
                    {data.finalization.isFinalized ? 'FINALISED & LOCKED' : 'LIVE OPERATIONS'}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Certificates: {data.finalization.certificatesUnlocked ? 'Unlocked' : 'Locked until Finalisation'}
                  </p>
                </div>
              </div>
              <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap gap-2 rounded-2xl p-4 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('rounds')}
                  className="rounded-full bg-[#6D4AFF] px-4 py-2 font-bold text-[#101828] hover:bg-zinc-200"
                >
                  Open Rounds &amp; Swiss Pairings -&gt;
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('seating')}
                  className="rounded-full border border-amber-400/45 bg-amber-50 px-4 py-2 font-bold text-amber-700 hover:bg-amber-50"
                >
                  Open Smart Seating Plan &amp; Table QR -&gt;
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('standings')}
                  className="rounded-full border border-[#EAECF0] bg-white/[0.06] px-4 py-2 font-semibold text-[#101828]"
                >
                  Standings &amp; PDF/CSV Export -&gt;
                </button>
              </div>
            </div>
          )}

          {/* 2. PARTICIPANTS & ELIGIBILITY */}
          {activeTab === 'participants' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-3xl p-5 text-xs text-[#101828]">
              <h4 className="mb-3 font-display text-lg font-bold">
                Category Roster ({data.participants.length} entries)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-[#EAECF0] text-[10px] uppercase text-[#667085]">
                    <tr>
                      <th className="px-3 py-2">Player</th>
                      <th className="px-3 py-2">CKC ID</th>
                      <th className="px-3 py-2">Payment</th>
                      <th className="px-3 py-2">Reg Status</th>
                      <th className="px-3 py-2">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {data.participants.map((p) => (
                      <tr key={String(p.id)}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#101828]">{String(p.player_name)}</p>
                          <p className="text-[11px] text-[#667085]">
                            {String(p.phone ?? '')} • {String(p.email ?? '')}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono-id">
                          {String(p.ckc_player_id ?? 'Guest')}
                        </td>
                        <td className="px-3 py-2.5 font-mono-id">{String(p.payment_status)}</td>
                        <td className="px-3 py-2.5 font-mono-id">
                          {String(p.registration_status ?? 'pending')}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextAtt =
                                p.attendance_status === 'present' ? 'pending' : 'present';
                              await ckcService.adminApi.updateRegistrationAttendance(
                                String(p.id),
                                { attendanceStatus: nextAtt }
                              );
                              onToast(`Marked ${String(p.player_name)} -> ${nextAtt}`);
                              await loadWorkspace();
                            }}
                            className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${
                              p.attendance_status === 'present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'border border-[#EAECF0] text-[#475467]'
                            }`}
                          >
                            {String(p.attendance_status ?? 'pending')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. RULES & CONFIGURATION LOCK */}
          {activeTab === 'config' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 font-display text-lg font-bold">
                  <Lock className="h-4 w-4 text-amber-700" />
                  Arbiter Tournament Rules &amp; Tiebreaks
                </h4>
                {data.rulesConfig.rulesLocked && (
                  <span className="rounded-full border border-amber-400/40 bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-700">
                    LOCKED AFTER ROUND START
                  </span>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[10px] text-[#667085]">Pairing System</span>
                  <select
                    value={cfgFormat}
                    onChange={(e) => setCfgFormat(e.target.value as typeof cfgFormat)}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                  >
                    <option value="swiss" className="bg-[#F9FAFB] text-[#101828]">FIDE-Style Swiss</option>
                    <option value="round_robin" className="bg-[#F9FAFB] text-[#101828]">Round-Robin</option>
                    <option value="knockout" className="bg-[#F9FAFB] text-[#101828]">Knockout</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-[#667085]">Total Rounds</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={cfgRounds}
                    onChange={(e) => setCfgRounds(Number(e.target.value))}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                  />
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#EAECF0] px-3 py-2">
                  <input
                    type="checkbox"
                    checked={cfgLateEntry}
                    onChange={(e) => setCfgLateEntry(e.target.checked)}
                  />
                  <span>Allow Late Entry Pairing Injection</span>
                </label>
              </div>
              <p className="text-[11px] text-[#475467]">
                Tiebreak Priority Order:{' '}
                <strong className="text-[#101828]">
                  {data.rulesConfig.tiebreakOrder.join(' -> ')}
                </strong>
              </p>
              {data.rulesConfig.rulesLocked && (
                <input
                  placeholder="Chief Arbiter Override Reason (required to modify locked rules)..."
                  value={cfgOverrideReason}
                  onChange={(e) => setCfgOverrideReason(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              )}
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  onError('');
                  try {
                    await ckcService.adminApi.saveArbiterRulesConfig(tournament.id, {
                      pairingFormat: cfgFormat,
                      totalRounds: cfgRounds,
                      lateEntryAllowed: cfgLateEntry,
                      overrideUnlock: data.rulesConfig.rulesLocked && Boolean(cfgOverrideReason.trim()),
                      overrideReason: cfgOverrideReason.trim() || undefined,
                    });
                    onToast('Saved arbiter tournament rules & configuration.');
                    setCfgOverrideReason('');
                    await loadWorkspace();
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Failed to save rules.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-full bg-[#6D4AFF] px-5 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
              >
                Save Arbiter Rules Config
              </button>
            </div>
          )}

          {/* 4. ROUNDS, PAIRINGS & RESULT CORRECTION AUDIT */}
          {activeTab === 'rounds' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 text-xs text-[#101828]">
                <div>
                  <h4 className="font-display text-lg font-bold">
                    Round Lifecycle &amp; Authoritative Scoring
                  </h4>
                  <p className="text-[#667085]">
                    Generate Swiss/Round-Robin pairings, publish to mobile &amp; website, allocate tables, and verify results.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      onError('');
                      try {
                        await ckcService.adminApi.generateTournamentRound(tournament.id, {
                          categoryKey,
                          format: cfgFormat,
                        });
                        onToast(`Generated next ${cfgFormat} round for ${categoryKey.toUpperCase()}.`);
                        await loadWorkspace();
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Failed to generate round.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Generate Next Round
                  </button>
                </div>
              </div>

              {data.rounds.map((r) => {
                const rid = String(r.id);
                const rPairings = data.pairings.filter((p) => String(p.round_id) === rid);
                const isPub = Boolean(r.is_published);
                return (
                  <div key={rid} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-3 rounded-3xl p-5 text-xs text-[#101828]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECF0] pb-3">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-bold">
                          Round {Number(r.round_number)}
                        </span>
                        <span className="rounded-full border border-[#EAECF0] px-2.5 py-0.5 font-mono-id text-[10px] uppercase">
                          {String(r.status ?? (isPub ? 'published' : 'draft'))}
                        </span>
                        <span className="rounded-full bg-[#F9FAFB] px-2.5 py-0.5 font-mono-id text-[10px]">
                          {isPub ? 'PUBLIC LIVE' : 'DRAFT ONLY'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await ckcService.adminApi.allocateRoundTables(tournament.id, rid, true);
                              onToast(`Auto-allocated Round ${Number(r.round_number)} boards onto physical Table QR units & pushed alerts!`);
                              await loadWorkspace();
                            } catch (err) {
                              onError(err instanceof Error ? err.message : 'Table allocation failed.');
                            }
                          }}
                          className="rounded-full border border-amber-400/45 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-700"
                        >
                          Auto-Allocate Tables + Notify
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ckcService.adminApi.runRoundLifecycle(tournament.id, {
                              roundId: rid,
                              action: isPub ? 'unpublish' : 'publish',
                            });
                            onToast(isPub ? 'Unpublished round.' : 'Published round & notified players.');
                            await loadWorkspace();
                          }}
                          className="rounded-full border border-[#EAECF0] px-3 py-1.5 text-[11px] font-semibold text-[#101828]"
                        >
                          {isPub ? 'Unpublish' : 'Publish Pairings'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ckcService.adminApi.runRoundLifecycle(tournament.id, {
                              roundId: rid,
                              action: 'start_round',
                            });
                            onToast(`Round ${Number(r.round_number)} started!`);
                            await loadWorkspace();
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-3 py-1.5 text-[11px] font-bold text-black"
                        >
                          <Play className="h-3 w-3" /> Start Round
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await ckcService.adminApi.runRoundLifecycle(tournament.id, {
                                roundId: rid,
                                action: 'complete_round',
                              });
                              onToast(`Round ${Number(r.round_number)} marked COMPLETED.`);
                              await loadWorkspace();
                            } catch (err) {
                              onError(err instanceof Error ? err.message : 'Cannot complete round yet.');
                            }
                          }}
                          className="rounded-full border border-sky-400/40 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-700"
                        >
                          Complete Round
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="border-b border-[#EAECF0] text-[10px] uppercase text-[#667085]">
                          <tr>
                            <th className="px-2 py-2">Board</th>
                            <th className="px-2 py-2">Table QR</th>
                            <th className="px-2 py-2">White Player</th>
                            <th className="px-2 py-2">Black Player</th>
                            <th className="px-2 py-2">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAECF0]">
                          {rPairings.map((p) => {
                            const pid = String(p.id);
                            return (
                              <tr key={pid}>
                                <td className="px-2 py-2 font-mono-id font-bold">
                                  #{Number(p.board_number)}
                                </td>
                                <td className="px-2 py-2">
                                  {p.is_bye ? (
                                    <span className="text-[#667085]">BYE</span>
                                  ) : (
                                    <select
                                      value={p.tableId ?? ''}
                                      onChange={async (e) => {
                                        const tidTarget = e.target.value;
                                        if (!tidTarget) return;
                                        try {
                                          await ckcService.adminApi.assignPairingTable(
                                            tournament.id,
                                            pid,
                                            tidTarget
                                          );
                                          onToast('Assigned table to board.');
                                          await loadWorkspace();
                                        } catch (err) {
                                          onError(err instanceof Error ? err.message : 'Table conflict.');
                                        }
                                      }}
                                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-lg px-2 py-1 text-[11px]"
                                    >
                                      <option value="" className="bg-[#F9FAFB] text-[#101828]">
                                        Unseated
                                      </option>
                                      {data.tables
                                        .filter((t) => t.isActive)
                                        .map((t) => (
                                          <option
                                            key={t.id}
                                            value={t.id}
                                            className="bg-[#F9FAFB] text-[#101828]"
                                          >
                                            {t.tableCode} ({t.hallZone})
                                          </option>
                                        ))}
                                    </select>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <span className="font-semibold text-[#101828]">
                                    {String(p.white_player_name)}
                                  </span>
                                  {p.whitePresent && (
                                    <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                      SEATED
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <span>{String(p.black_player_name ?? 'BYE')}</span>
                                  {p.blackPresent && (
                                    <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                      SEATED
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <select
                                    value={String(p.result ?? 'pending')}
                                    onChange={async (e) => {
                                      const nextRes = e.target.value;
                                      const prevRes = String(p.result ?? 'pending');
                                      let reason: string | undefined;
                                      if (prevRes !== 'pending' && prevRes !== nextRes) {
                                        const entered = window.prompt(
                                          `Modifying confirmed result (${prevRes} -> ${nextRes}). Enter mandatory Arbiter Audit Reason:`
                                        );
                                        if (!entered || entered.trim().length < 3) return;
                                        reason = entered.trim();
                                      }
                                      try {
                                        await ckcService.adminApi.submitArbiterResult(tournament.id, {
                                          pairingId: pid,
                                          result: nextRes,
                                          reason,
                                        });
                                        onToast(`Updated Board #${Number(p.board_number)} result -> ${nextRes}.`);
                                        await loadWorkspace();
                                      } catch (err) {
                                        onError(err instanceof Error ? err.message : 'Score update failed.');
                                      }
                                    }}
                                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-lg px-2 py-1 font-mono-id text-[11px]"
                                  >
                                    {['pending', '1-0', '0-1', '0.5-0.5', '1-0F', '0-1F', 'bye'].map((code) => (
                                      <option key={code} value={code} className="bg-[#F9FAFB] text-[#101828]">
                                        {code}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}

              {data.correctionLogs.length > 0 && (
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-3xl p-5 text-xs text-[#101828]">
                  <h4 className="mb-2 font-display text-base font-bold text-amber-700">
                    Result Correction Audit Trail
                  </h4>
                  <div className="space-y-1.5">
                    {data.correctionLogs.map((c) => (
                      <div key={c.id} className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5">
                        <span className="font-mono-id text-amber-700">
                          {c.previousResult} -&gt; {c.newResult}
                        </span>{' '}
                        by <strong>{c.changedByEmail}</strong> • Reason: {c.reason} (
                        {new Date(c.createdAt).toLocaleString()})
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. SMART SEATING PLAN, PHYSICAL TABLES & PRINTABLE TABLE QR */}
          {activeTab === 'seating' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="flex items-center gap-2 font-display text-lg font-bold">
                      <QrCode className="h-5 w-5 text-amber-700" />
                      Physical Hall Tables &amp; Permanent Table QR Cards
                    </h4>
                    <p className="text-[#667085]">
                      Each table gets one opaque persistent QR valid across all rounds. Print A4 sheets or individual A5 cards.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSeatingViewMode(seatingViewMode === 'grid' ? 'list' : 'grid')}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] px-3 py-1.5 font-semibold text-[#101828]"
                    >
                      {seatingViewMode === 'grid' ? <List className="h-3.5 w-3.5" /> : <Grid className="h-3.5 w-3.5" />}
                      {seatingViewMode === 'grid' ? 'List View' : 'Grid Map'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintTables('a4')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828] hover:bg-zinc-200"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print All Table QRs (A4)
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintTables('a5')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-50 px-4 py-1.5 font-bold text-amber-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Single Cards (A5)
                    </button>
                  </div>
                </div>

                {/* Bulk Table Generator */}
                <div className="grid gap-3 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3 sm:grid-cols-4">
                  <label className="block">
                    <span className="text-[10px] text-[#667085]">Generate Count</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={tableGenCount}
                      onChange={(e) => setTableGenCount(Number(e.target.value))}
                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-1.5"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[#667085]">Label Prefix</span>
                    <input
                      value={tableGenPrefix}
                      onChange={(e) => setTableGenPrefix(e.target.value)}
                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-1.5"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[#667085]">Hall / Floor Zone</span>
                    <input
                      value={tableGenZone}
                      onChange={(e) => setTableGenZone(e.target.value)}
                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-1.5"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        onError('');
                        try {
                          const res = await ckcService.adminApi.generateTournamentTables(tournament.id, {
                            count: tableGenCount,
                            prefix: tableGenPrefix,
                            hallZone: tableGenZone,
                          });
                          onToast(`Created ${res.createdCount} permanent Table QR code(s).`);
                          await loadWorkspace();
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Failed to generate tables.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="w-full rounded-full bg-amber-400 py-2 font-bold text-black hover:bg-amber-300"
                    >
                      + Generate Physical Tables
                    </button>
                  </div>
                </div>

                {/* Live Seating Monitor Grid or List */}
                {data.tables.length === 0 ? (
                  <p className="py-8 text-center text-[#667085]">
                    No physical tables configured yet. Generate tables above to create permanent Table QR cards and enable automatic round seating.
                  </p>
                ) : seatingViewMode === 'grid' ? (
                  <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {data.tables.map((t) => {
                      const assign = latestRound
                        ? data.tableAssignments.find(
                            (a) => a.tableId === t.id && a.roundId === String(latestRound.id)
                          )
                        : undefined;
                      const pairing = assign
                        ? data.pairings.find((p) => String(p.id) === assign.pairingId)
                        : undefined;
                      const statusColor =
                        t.status === 'maintenance' || !t.isActive
                          ? 'border-[#D0D5DD]/40 bg-[#F9FAFB]'
                          : assign?.matchStatus === 'issue_flagged'
                            ? 'border-rose-200 bg-rose-50'
                            : assign?.matchStatus === 'result_recorded'
                              ? 'border-sky-400/50 bg-sky-50'
                              : assign?.whitePresent && assign?.blackPresent
                                ? 'border-emerald-400/55 bg-emerald-50'
                                : assign
                                  ? 'border-amber-400/50 bg-amber-50'
                                  : 'border-[#EAECF0] bg-[#F9FAFB]';
                      return (
                        <div key={t.id} className={`rounded-2xl border p-3.5 ${statusColor}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-display text-base font-bold text-[#101828]">
                                {t.tableCode}
                              </p>
                              <p className="text-[10px] text-[#667085]">{t.hallZone}</p>
                            </div>
                            <span className="font-mono-id rounded-full border border-[#EAECF0] px-2 py-0.5 text-[9px] uppercase text-[#344054]">
                              {t.status === 'maintenance' || !t.isActive
                                ? 'OFFLINE'
                                : assign?.matchStatus?.replace(/_/g, ' ') ?? 'VACANT'}
                            </span>
                          </div>
                          {pairing ? (
                            <div className="mt-2.5 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2 text-[11px]">
                              <p className="font-mono-id text-[10px] text-amber-700">
                                Round {Number(pairing.round_number)} • Board #{Number(pairing.board_number)} • Result: {String(pairing.result)}
                              </p>
                              <p className="mt-1 text-[#101828]">
                                W: {String(pairing.white_player_name)} {assign?.whitePresent ? '✓' : '○'}
                              </p>
                              <p className="text-[#475467]">
                                B: {String(pairing.black_player_name ?? 'BYE')} {assign?.blackPresent ? '✓' : '○'}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-3 text-[11px] text-[#667085]">
                              No board currently assigned for active round.
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                            <button
                              type="button"
                              onClick={() => handlePrintTables('a5', [t])}
                              className="rounded-lg border border-[#EAECF0] px-2 py-1 text-[#101828] hover:bg-[#F2F4F7]"
                            >
                              Print QR
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Regenerate QR token for ${t.tableCode}? Previous printed QR will stop working.`)) return;
                                await ckcService.adminApi.updatePhysicalTable(t.id, { regenerateQr: true });
                                onToast(`Rotated QR token for ${t.tableCode}.`);
                                await loadWorkspace();
                              }}
                              className="rounded-lg border border-amber-400/35 px-2 py-1 text-amber-700 hover:bg-amber-50"
                            >
                              Rotate QR
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextMaint = t.status === 'maintenance' ? 'available' : 'maintenance';
                                await ckcService.adminApi.updatePhysicalTable(t.id, {
                                  status: nextMaint,
                                  isActive: nextMaint !== 'maintenance',
                                });
                                onToast(`${t.tableCode} marked ${nextMaint}.`);
                                await loadWorkspace();
                              }}
                              className="rounded-lg border border-[#EAECF0] px-2 py-1 text-[#475467] hover:bg-[#F2F4F7]"
                            >
                              {t.status === 'maintenance' ? 'Enable' : 'Maint.'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-[#EAECF0] text-[10px] uppercase text-[#667085]">
                        <tr>
                          <th className="px-3 py-2">Table</th>
                          <th className="px-3 py-2">Hall Zone</th>
                          <th className="px-3 py-2">QR Token</th>
                          <th className="px-3 py-2">Active Pairing</th>
                          <th className="px-3 py-2">White / Black Presence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAECF0]">
                        {data.tables.map((t) => {
                          const assign = latestRound
                            ? data.tableAssignments.find(
                                (a) => a.tableId === t.id && a.roundId === String(latestRound.id)
                              )
                            : undefined;
                          const pairing = assign
                            ? data.pairings.find((p) => String(p.id) === assign.pairingId)
                            : undefined;
                          return (
                            <tr key={t.id}>
                              <td className="px-3 py-2 font-bold">{t.tableCode}</td>
                              <td className="px-3 py-2">{t.hallZone}</td>
                              <td className="px-3 py-2 font-mono-id text-[10px] text-amber-700">
                                {t.qrToken}
                              </td>
                              <td className="px-3 py-2">
                                {pairing
                                  ? `B#${Number(pairing.board_number)}: ${String(pairing.white_player_name)} vs ${String(pairing.black_player_name ?? 'BYE')}`
                                  : 'Vacant'}
                              </td>
                              <td className="px-3 py-2">
                                {assign
                                  ? `W:${assign.whitePresent ? 'Present' : 'Wait'} • B:${assign.blackPresent ? 'Present' : 'Wait'}`
                                  : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {data.seatingVerifications.length > 0 && (
                <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-3xl p-5 text-xs text-[#101828]">
                  <h4 className="mb-2 font-display text-base font-bold">
                    Recent Round-Wise Seating Verifications &amp; Flags
                  </h4>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto">
                    {data.seatingVerifications.slice(0, 30).map((sv) => (
                      <div key={sv.id} className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5">
                        <strong>{sv.tableCode}</strong> • Action: <span className="font-mono-id text-amber-700">{sv.sideVerified.toUpperCase()}</span>{' '}
                        {sv.issueReason ? `• Flag: ${sv.issueReason}` : ''} • Verified by {sv.verifiedByEmail} (
                        {new Date(sv.createdAt).toLocaleTimeString()})
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. LIVE STANDINGS + PDF/CSV EXPORT */}
          {activeTab === 'standings' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-lg font-bold">
                  Authoritative Tiebreak Standings ({categoryKey.toUpperCase()})
                </h4>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadStandingsCsv}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] px-3.5 py-1.5 font-semibold text-[#101828]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintStandingsPdf}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] px-3.5 py-1.5 font-semibold text-[#101828]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Export Standings PDF
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await ckcService.adminApi.syncStandingsToResults(tournament.id, categoryKey);
                      onToast('Synced Top 10 standings to Draft Results & Certificates.');
                    }}
                    className="rounded-full bg-amber-400 px-4 py-1.5 font-bold text-black"
                  >
                    Sync Standings -&gt; Official Results
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-[#EAECF0] text-[10px] uppercase text-[#667085]">
                    <tr>
                      <th className="px-3 py-2">Rank</th>
                      <th className="px-3 py-2">Player</th>
                      <th className="px-3 py-2">CKC ID</th>
                      <th className="px-3 py-2">Played</th>
                      <th className="px-3 py-2">W / D / L</th>
                      <th className="px-3 py-2">Points</th>
                      <th className="px-3 py-2">Buchholz</th>
                      <th className="px-3 py-2">SB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {data.standings.map((s) => (
                      <tr key={s.registrationId}>
                        <td className="px-3 py-2 font-mono-id font-bold text-amber-700">#{s.rank}</td>
                        <td className="px-3 py-2 font-semibold">{s.playerName}</td>
                        <td className="px-3 py-2 font-mono-id">{s.ckcPlayerId ?? 'Guest'}</td>
                        <td className="px-3 py-2">{s.played}</td>
                        <td className="px-3 py-2">
                          {s.wins} / {s.draws} / {s.losses}
                        </td>
                        <td className="px-3 py-2 font-mono-id font-bold text-emerald-700">
                          {s.points}
                        </td>
                        <td className="px-3 py-2 font-mono-id">{s.buchholz}</td>
                        <td className="px-3 py-2 font-mono-id">{s.sonnebornBerger}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. ARBITER DUTIES & PERMISSIONS */}
          {activeTab === 'arbiters' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
              <h4 className="flex items-center gap-2 font-display text-lg font-bold">
                <UserCheck className="h-4 w-4 text-amber-700" />
                Tournament Arbiter &amp; Floor Official Assignments
              </h4>
              <div className="grid gap-3 sm:grid-cols-4">
                <select
                  value={arbEmail}
                  onChange={(e) => setArbEmail(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-[#F9FAFB] text-[#101828]">Select Staff Member...</option>
                  {staffList.map((st) => (
                    <option key={st.id} value={st.email} className="bg-[#F9FAFB] text-[#101828]">
                      {st.fullName} ({st.designation || st.role})
                    </option>
                  ))}
                </select>
                <select
                  value={arbRole}
                  onChange={(e) => setArbRole(e.target.value as typeof arbRole)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                >
                  <option value="chief_arbiter" className="bg-[#F9FAFB] text-[#101828]">Chief Arbiter</option>
                  <option value="deputy_chief_arbiter" className="bg-[#F9FAFB] text-[#101828]">Deputy Chief Arbiter</option>
                  <option value="sector_arbiter" className="bg-[#F9FAFB] text-[#101828]">Sector Arbiter</option>
                  <option value="floor_official" className="bg-[#F9FAFB] text-[#101828]">Floor Seating Official</option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder="Board From"
                    value={arbBoards.from}
                    onChange={(e) => setArbBoards({ ...arbBoards, from: Number(e.target.value) })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-2 py-2"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="To"
                    value={arbBoards.to}
                    onChange={(e) => setArbBoards({ ...arbBoards, to: Number(e.target.value) })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-2 py-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!arbEmail) {
                      onError('Select a staff member email first.');
                      return;
                    }
                    const staff = staffList.find((s) => s.email === arbEmail);
                    await ckcService.adminApi.assignTournamentArbiter(tournament.id, {
                      staffEmail: arbEmail,
                      staffName: staff?.fullName ?? arbEmail,
                      arbiterRole: arbRole,
                      categoryKey,
                      boardFrom: arbBoards.from,
                      boardTo: arbBoards.to,
                    });
                    onToast(`Assigned ${staff?.fullName ?? arbEmail} as ${arbRole}.`);
                    await loadWorkspace();
                  }}
                  className="rounded-full bg-[#6D4AFF] px-4 py-2 font-bold text-[#101828]"
                >
                  + Assign Arbiter
                </button>
              </div>
              <div className="space-y-2">
                {data.arbiters.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3"
                  >
                    <div>
                      <p className="font-bold text-[#101828]">
                        {a.staffName} • <span className="text-amber-700">{a.arbiterRole.replace(/_/g, ' ')}</span>
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {a.staffEmail} • Scope: {a.categoryKey ?? 'All Categories'} • Boards {a.boardFrom ?? 1}–{a.boardTo ?? 'All'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await ckcService.adminApi.removeTournamentArbiter(tournament.id, a.id);
                        onToast('Removed arbiter assignment.');
                        await loadWorkspace();
                      }}
                      className="rounded-full border border-rose-400/40 px-3 py-1 text-[10px] text-rose-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. INCIDENTS & DISPUTES */}
          {activeTab === 'incidents' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
              <h4 className="flex items-center gap-2 font-display text-lg font-bold">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                Arbiter Incidents, Time Claims &amp; Seating Disputes
              </h4>
              <div className="grid gap-3 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3 sm:grid-cols-4">
                <input
                  type="number"
                  min={1}
                  placeholder="Round #"
                  value={incRound}
                  onChange={(e) => setIncRound(Number(e.target.value))}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Board #"
                  value={incBoard}
                  onChange={(e) => setIncBoard(Number(e.target.value))}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                />
                <input
                  placeholder="Player Name / CKC ID"
                  value={incPlayer}
                  onChange={(e) => setIncPlayer(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                />
                <select
                  value={incType}
                  onChange={(e) => setIncType(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
                >
                  <option value="protest" className="bg-[#F9FAFB] text-[#101828]">Protest / Appeal</option>
                  <option value="fair_play" className="bg-[#F9FAFB] text-[#101828]">Fair Play Review</option>
                  <option value="seating_issue" className="bg-[#F9FAFB] text-[#101828]">Seating Mismatch</option>
                  <option value="clock_claim" className="bg-[#F9FAFB] text-[#101828]">Clock / Rule Claim</option>
                </select>
                <textarea
                  rows={2}
                  placeholder="Describe incident / arbiter ruling..."
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none sm:col-span-3 rounded-xl px-3 py-2"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!incDesc.trim()) return;
                    await ckcService.adminApi.createTournamentIncident(tournament.id, {
                      categoryKey,
                      roundNumber: incRound,
                      boardNumber: incBoard,
                      incidentType: incType as never,
                      playerName: incPlayer.trim() || undefined,
                      description: incDesc.trim(),
                    });
                    setIncDesc('');
                    onToast('Incident logged for Arbiter Review.');
                    await loadWorkspace();
                  }}
                  className="rounded-full bg-[#6D4AFF] px-4 py-2 font-bold text-[#101828]"
                >
                  Log Incident
                </button>
              </div>
              <div className="space-y-2">
                {data.incidents.map((inc) => (
                  <div
                    key={String(inc.id)}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3"
                  >
                    <div>
                      <p className="font-bold text-[#101828]">
                        {String(inc.incident_type).toUpperCase()} • R{Number(inc.round_number ?? 1)} B{Number(inc.board_number ?? 1)}{' '}
                        {inc.player_name ? `(${String(inc.player_name)})` : ''}
                      </p>
                      <p className="text-[#475467]">{String(inc.description)}</p>
                    </div>
                    {inc.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const resText = window.prompt('Enter final Arbiter Resolution note:') || 'Resolved by Arbiter';
                          await ckcService.adminApi.updateTournamentIncident(String(inc.id), {
                            status: 'resolved',
                            resolution: resText,
                          });
                          onToast('Incident marked resolved.');
                          await loadWorkspace();
                        }}
                        className="rounded-full bg-emerald-400 px-3 py-1 text-[10px] font-bold text-black"
                      >
                        Resolve Incident
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. TOURNAMENT FINALISATION & CERTIFICATE GATE */}
          {activeTab === 'finalise' && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-3xl p-5 text-xs text-[#101828]">
              <h4 className="flex items-center gap-2 font-display text-lg font-bold">
                <ClipboardCheck className="h-5 w-5 text-emerald-700" />
                Tournament Finalisation &amp; Certificate Issuance Gate
              </h4>
              <div className="space-y-2 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                <p className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${data.liveStats.pendingResultsCurrentRound === 0 ? 'text-emerald-700' : 'text-amber-700'}`}
                  />
                  Pending Results Remaining: {data.liveStats.pendingResultsCurrentRound}
                </p>
                <p className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${data.incidents.filter((i) => i.status === 'open').length === 0 ? 'text-emerald-700' : 'text-amber-700'}`}
                  />
                  Open Unresolved Incidents: {data.incidents.filter((i) => i.status === 'open').length}
                </p>
                <p className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-700" />
                  Finalisation Status:{' '}
                  <strong>{data.finalization.isFinalized ? 'FINALISED & CERTIFICATES UNLOCKED' : 'Pending Arbiter Sign-Off'}</strong>
                </p>
              </div>
              <textarea
                rows={2}
                placeholder="Chief Arbiter final verification notes..."
                value={finalNotes}
                onChange={(e) => setFinalNotes(e.target.value)}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  onError('');
                  try {
                    await ckcService.adminApi.finaliseTournament(tournament.id, {
                      unlockCertificates: true,
                      notes: finalNotes.trim() || undefined,
                    });
                    onToast('Tournament finalised cleanly and Official Certificates unlocked!');
                    await loadWorkspace();
                    await onRefreshParent();
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Finalisation checklist incomplete.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-6 py-2.5 text-xs font-bold text-black hover:bg-emerald-300 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                Finalise Tournament &amp; Unlock Certificates
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
