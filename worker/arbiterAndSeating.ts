import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  computeCategoryStandings,
  resultToPoints,
  type EnginePairingInput,
  type PairingResult,
} from '../src/lib/tournamentEngine';
import { dispatchSystemPush } from './pushNotifications';

export interface ArbiterAuthUser {
  sub: string;
  email: string;
  role: string;
  panelPermissions?: string[];
}

export interface TournamentRulesConfig {
  tournamentId: string;
  pairingFormat: 'swiss' | 'round_robin' | 'knockout';
  totalRounds: number;
  tiebreakOrder: string[];
  byePoints: number;
  forfeitPoints: number;
  lateEntryAllowed: boolean;
  rulesLocked: boolean;
  lockedAt?: string | null;
  lockedBy?: string | null;
  updatedAt: string;
}

export interface TournamentFinalizationRecord {
  tournamentId: string;
  isFinalized: boolean;
  certificatesUnlocked: boolean;
  finalizedAt?: string | null;
  finalizedBy?: string | null;
  checklist: Record<string, boolean>;
  notes?: string | null;
  updatedAt: string;
}

export interface TournamentTableRecord {
  id: string;
  tournamentId: string;
  tableNumber: number;
  tableCode: string;
  displayLabel: string;
  hallZone: string;
  boardCapacity: number;
  status: 'available' | 'assigned' | 'in_progress' | 'completed' | 'unavailable' | 'maintenance';
  qrToken: string;
  qrPayload: string;
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoundTableAssignmentRecord {
  id: string;
  tournamentId: string;
  categoryKey: string;
  roundId: string;
  roundNumber: number;
  pairingId: string;
  tableId: string;
  tableCode: string;
  whiteRegistrationId?: string | null;
  blackRegistrationId?: string | null;
  whitePresent: boolean;
  blackPresent: boolean;
  matchStatus:
    | 'awaiting_players'
    | 'one_present'
    | 'both_present'
    | 'in_progress'
    | 'issue_flagged'
    | 'result_recorded'
    | 'completed';
  assignedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeatingVerificationRecord {
  id: string;
  tournamentId: string;
  roundId: string;
  pairingId: string;
  tableId: string;
  tableCode: string;
  sideVerified: 'white' | 'black' | 'both' | 'issue' | 'result';
  playerRegistrationId?: string | null;
  verifiedBy?: string | null;
  verifiedByEmail?: string | null;
  issueReason?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface ArbiterAssignmentRecord {
  id: string;
  tournamentId: string;
  userId?: string | null;
  staffEmail: string;
  staffName: string;
  arbiterRole: 'chief_arbiter' | 'deputy_chief_arbiter' | 'sector_arbiter' | 'floor_official';
  categoryKey?: string | null;
  roundNumber?: number | null;
  boardFrom?: number | null;
  boardTo?: number | null;
  assignedBy?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ResultCorrectionLogRecord {
  id: string;
  tournamentId: string;
  roundId: string;
  pairingId: string;
  previousResult?: string | null;
  newResult: string;
  reason: string;
  changedBy?: string | null;
  changedByEmail?: string | null;
  createdAt: string;
}

interface ArbiterSeatingFallbackStore {
  rules: Record<string, TournamentRulesConfig>;
  finalizations: Record<string, TournamentFinalizationRecord>;
  tables: TournamentTableRecord[];
  assignments: RoundTableAssignmentRecord[];
  verifications: SeatingVerificationRecord[];
  arbiters: ArbiterAssignmentRecord[];
  corrections: ResultCorrectionLogRecord[];
}

const FALLBACK_KEY = 'arbiter_seating_store_v1';

function isMissingRelation(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /does not exist|schema cache|Could not find the.*column/i.test(err.message ?? '')
  );
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function hasArbiterAccess(auth: ArbiterAuthUser): boolean {
  if (auth.role === 'admin') return true;
  if (auth.role === 'tournament_manager') return true;
  const perms = auth.panelPermissions ?? [];
  return perms.includes('tournaments') || perms.includes('certificates') || perms.includes('registrations');
}

function buildTableQrPayload(tournamentId: string, qrToken: string): string {
  return `ckc:table:${tournamentId}:${qrToken}`;
}

export function extractQrTokenFromInput(raw: string): {
  tournamentId?: string;
  qrToken?: string;
  tableCode?: string;
  rawCode: string;
} {
  const rawCode = raw.trim();
  if (rawCode.startsWith('ckc:table:')) {
    const parts = rawCode.split(':');
    return {
      tournamentId: parts[2] || undefined,
      qrToken: parts[3] || undefined,
      rawCode,
    };
  }
  const urlMatch = rawCode.match(/tbl_[a-zA-Z0-9_-]+/);
  if (urlMatch) {
    return { qrToken: urlMatch[0], rawCode };
  }
  if (/^table\s*\d+$/i.test(rawCode) || /^t-?\d+$/i.test(rawCode)) {
    const num = rawCode.replace(/\D/g, '');
    return { tableCode: `Table ${num.padStart(3, '0')}`, rawCode };
  }
  return { rawCode };
}

async function readFallback(sb: SupabaseClient): Promise<ArbiterSeatingFallbackStore> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config')
    .eq('id', FALLBACK_KEY)
    .maybeSingle();
  const raw = (data as { published_config?: unknown } | null)?.published_config;
  if (!raw || typeof raw !== 'object') {
    return {
      rules: {},
      finalizations: {},
      tables: [],
      assignments: [],
      verifications: [],
      arbiters: [],
      corrections: [],
    };
  }
  const p = raw as Partial<ArbiterSeatingFallbackStore>;
  return {
    rules: p.rules && typeof p.rules === 'object' ? p.rules : {},
    finalizations: p.finalizations && typeof p.finalizations === 'object' ? p.finalizations : {},
    tables: Array.isArray(p.tables) ? p.tables : [],
    assignments: Array.isArray(p.assignments) ? p.assignments : [],
    verifications: Array.isArray(p.verifications) ? p.verifications : [],
    arbiters: Array.isArray(p.arbiters) ? p.arbiters : [],
    corrections: Array.isArray(p.corrections) ? p.corrections : [],
  };
}

async function writeFallback(sb: SupabaseClient, store: ArbiterSeatingFallbackStore): Promise<void> {
  const safe: ArbiterSeatingFallbackStore = {
    ...store,
    verifications: store.verifications.slice(0, 3000),
    corrections: store.corrections.slice(0, 1500),
  };
  await sb.from('site_settings').upsert(
    {
      id: FALLBACK_KEY,
      draft_config: safe,
      published_config: safe,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

async function writeArbiterAudit(
  sb: SupabaseClient,
  auth: ArbiterAuthUser,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string
): Promise<void> {
  await sb
    .from('audit_logs')
    .insert({
      id: `aud_${crypto.randomUUID()}`,
      actor_user_id: auth.sub,
      actor_name: auth.email,
      actor_role: auth.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      created_at: new Date().toISOString(),
    })
    .then(() => undefined, () => undefined);
}

async function getTablesForTournament(sb: SupabaseClient, tournamentId: string): Promise<TournamentTableRecord[]> {
  const { data, error } = await sb
    .from('tournament_tables')
    .select('*')
    .eq('tournament_id', tournamentId)
    .order('table_number', { ascending: true });
  if (!error && data) {
    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      tournamentId: String(r.tournament_id),
      tableNumber: Number(r.table_number),
      tableCode: String(r.table_code),
      displayLabel: String(r.display_label),
      hallZone: String(r.hall_zone ?? 'Main Playing Hall'),
      boardCapacity: Number(r.board_capacity ?? 1),
      status: String(r.status ?? 'available') as TournamentTableRecord['status'],
      qrToken: String(r.qr_token),
      qrPayload: buildTableQrPayload(String(r.tournament_id), String(r.qr_token)),
      isActive: Boolean(r.is_active),
      notes: r.notes ? String(r.notes) : null,
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }
  const fb = await readFallback(sb);
  return fb.tables
    .filter((t) => t.tournamentId === tournamentId)
    .sort((a, b) => a.tableNumber - b.tableNumber);
}

async function getAssignmentsForTournament(
  sb: SupabaseClient,
  tournamentId: string
): Promise<RoundTableAssignmentRecord[]> {
  const { data, error } = await sb
    .from('round_table_assignments')
    .select('*')
    .eq('tournament_id', tournamentId)
    .order('created_at', { ascending: false });
  if (!error && data) {
    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      tournamentId: String(r.tournament_id),
      categoryKey: String(r.category_key),
      roundId: String(r.round_id),
      roundNumber: Number(r.round_number),
      pairingId: String(r.pairing_id),
      tableId: String(r.table_id),
      tableCode: String(r.table_code),
      whiteRegistrationId: r.white_registration_id ? String(r.white_registration_id) : null,
      blackRegistrationId: r.black_registration_id ? String(r.black_registration_id) : null,
      whitePresent: Boolean(r.white_present),
      blackPresent: Boolean(r.black_present),
      matchStatus: String(r.match_status ?? 'awaiting_players') as RoundTableAssignmentRecord['matchStatus'],
      assignedBy: r.assigned_by ? String(r.assigned_by) : null,
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }
  const fb = await readFallback(sb);
  return fb.assignments.filter((a) => a.tournamentId === tournamentId);
}

async function getAllTablesAcrossTournaments(sb: SupabaseClient): Promise<TournamentTableRecord[]> {
  const { data, error } = await sb.from('tournament_tables').select('*');
  if (!error && data) {
    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      tournamentId: String(r.tournament_id),
      tableNumber: Number(r.table_number),
      tableCode: String(r.table_code),
      displayLabel: String(r.display_label),
      hallZone: String(r.hall_zone ?? 'Main Playing Hall'),
      boardCapacity: Number(r.board_capacity ?? 1),
      status: String(r.status ?? 'available') as TournamentTableRecord['status'],
      qrToken: String(r.qr_token),
      qrPayload: buildTableQrPayload(String(r.tournament_id), String(r.qr_token)),
      isActive: Boolean(r.is_active),
      notes: r.notes ? String(r.notes) : null,
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }
  const fb = await readFallback(sb);
  return fb.tables;
}

export async function getPlayerLiveSeatingCards(
  sb: SupabaseClient,
  regIds: string[]
): Promise<Array<Record<string, unknown>>> {
  if (!regIds.length) return [];
  const regSet = new Set(regIds);
  const { data: pubRounds } = await sb
    .from('tournament_rounds')
    .select('*')
    .eq('is_published', true);
  const rounds = (pubRounds ?? []) as Array<Record<string, unknown>>;
  if (!rounds.length) return [];

  const roundIds = rounds.map((r) => String(r.id));
  const roundMap = new Map(rounds.map((r) => [String(r.id), r]));
  const tourIds = Array.from(new Set(rounds.map((r) => String(r.tournament_id))));

  const [{ data: pairingsData }, { data: toursData }, allTables, fb] = await Promise.all([
    sb
      .from('tournament_pairings')
      .select('*')
      .in('round_id', roundIds)
      .order('round_number', { ascending: false }),
    sb.from('tournaments').select('id, title, venue, start_date_label').in('id', tourIds),
    getAllTablesAcrossTournaments(sb),
    readFallback(sb),
  ]);

  const tourMap = new Map(
    ((toursData ?? []) as Array<Record<string, unknown>>).map((t) => [String(t.id), t])
  );
  const tableMap = new Map(allTables.map((t) => [t.id, t]));

  // Pull DB assignments if present
  let assignments: RoundTableAssignmentRecord[] = fb.assignments;
  const { data: dbAssign, error: dbAssignErr } = await sb
    .from('round_table_assignments')
    .select('*')
    .in('round_id', roundIds);
  if (!dbAssignErr && dbAssign) {
    assignments = (dbAssign as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      tournamentId: String(r.tournament_id),
      categoryKey: String(r.category_key),
      roundId: String(r.round_id),
      roundNumber: Number(r.round_number),
      pairingId: String(r.pairing_id),
      tableId: String(r.table_id),
      tableCode: String(r.table_code),
      whiteRegistrationId: r.white_registration_id ? String(r.white_registration_id) : null,
      blackRegistrationId: r.black_registration_id ? String(r.black_registration_id) : null,
      whitePresent: Boolean(r.white_present),
      blackPresent: Boolean(r.black_present),
      matchStatus: String(r.match_status ?? 'awaiting_players') as RoundTableAssignmentRecord['matchStatus'],
      assignedBy: null,
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }
  const assignByPairing = new Map(assignments.map((a) => [a.pairingId, a]));

  const out: Array<Record<string, unknown>> = [];
  for (const p of (pairingsData ?? []) as Array<Record<string, unknown>>) {
    const wId = p.white_registration_id ? String(p.white_registration_id) : '';
    const bId = p.black_registration_id ? String(p.black_registration_id) : '';
    const isWhite = regSet.has(wId);
    const isBlack = regSet.has(bId);
    if (!isWhite && !isBlack) continue;

    const pairingId = String(p.id);
    const roundId = String(p.round_id);
    const r = roundMap.get(roundId);
    const t = tourMap.get(String(p.tournament_id));
    const a = assignByPairing.get(pairingId);
    const tbl = a ? tableMap.get(a.tableId) : p.table_id ? tableMap.get(String(p.table_id)) : undefined;

    out.push({
      pairingId,
      roundId,
      tournamentId: String(p.tournament_id),
      tournamentTitle: String(t?.title ?? p.tournament_id),
      venue: String(t?.venue ?? 'Main Hall'),
      categoryKey: String(p.category_key ?? 'open'),
      roundNumber: Number(p.round_number),
      roundStatus: String(r?.status ?? 'published'),
      boardNumber: Number(p.board_number),
      tableId: a?.tableId ?? (p.table_id ? String(p.table_id) : null),
      tableCode: a?.tableCode ?? tbl?.tableCode ?? (p.table_code ? String(p.table_code) : null),
      tableLabel: tbl?.displayLabel ?? a?.tableCode ?? (p.table_code ? String(p.table_code) : null),
      hallZone: tbl?.hallZone ?? (p.table_zone ? String(p.table_zone) : 'Main Playing Hall'),
      color: isWhite ? 'White' : 'Black',
      opponentName: isWhite ? (p.black_player_name ?? 'BYE') : p.white_player_name,
      opponentCkcId: isWhite ? (p.black_ckc_id ?? null) : (p.white_ckc_id ?? null),
      whitePresent: a?.whitePresent ?? false,
      blackPresent: a?.blackPresent ?? false,
      matchStatus: a?.matchStatus ?? (p.result !== 'pending' ? 'result_recorded' : 'awaiting_players'),
      result: String(p.result ?? 'pending'),
    });
  }
  return out;
}

export async function handleArbiterAndSeatingApi(params: {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  auth: ArbiterAuthUser;
}): Promise<Response | null> {
  const { request, path, method, url, sb, auth } = params;

  const isArbiterPath =
    path.startsWith('/api/admin/tournaments/') &&
    (path.endsWith('/arbiter-centre') ||
      path.endsWith('/rules-config') ||
      path.endsWith('/arbiters') ||
      path.includes('/arbiters/') ||
      path.endsWith('/finalise') ||
      path.endsWith('/tables') ||
      path.endsWith('/tables/generate') ||
      path.endsWith('/allocate-tables') ||
      path.endsWith('/assign-table') ||
      path.endsWith('/lifecycle') ||
      path.endsWith('/correction'));

  const isStaffSeatingPath =
    path.startsWith('/api/staff/table-qr/') ||
    path.startsWith('/api/admin/tables/');

  if (!isArbiterPath && !isStaffSeatingPath) return null;

  if (!hasArbiterAccess(auth)) {
    return json({ error: 'Arbiter or tournament operations permission required.' }, 403);
  }

  // 1. ARBITER CONTROL CENTRE WORKSPACE FETCH
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/arbiter-centre') && method === 'GET') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/arbiter-centre', '')
    ).trim();
    const categoryKey = String(url.searchParams.get('categoryKey') ?? 'open').trim();

    const [
      { data: tour },
      { data: cats },
      { data: roundsData },
      { data: pairingsData },
      { data: regsData },
      { data: incidentsData },
      tables,
      assignments,
      fb,
    ] = await Promise.all([
      sb.from('tournaments').select('*').eq('id', tid).maybeSingle(),
      sb.from('tournament_categories').select('*').eq('tournament_id', tid).order('sort_order', { ascending: true }),
      sb.from('tournament_rounds').select('*').eq('tournament_id', tid).eq('category_key', categoryKey).order('round_number', { ascending: true }),
      sb.from('tournament_pairings').select('*').eq('tournament_id', tid).eq('category_key', categoryKey).order('round_number', { ascending: true }).order('board_number', { ascending: true }),
      sb.from('tournament_registrations').select('*').eq('tournament_id', tid).eq('category_id', categoryKey),
      sb.from('tournament_incidents').select('*').eq('tournament_id', tid).order('created_at', { ascending: false }),
      getTablesForTournament(sb, tid),
      getAssignmentsForTournament(sb, tid),
      readFallback(sb),
    ]);

    if (!tour) return json({ error: 'Tournament not found.' }, 404);

    // Rules Config (DB or fallback)
    const { data: rulesRow, error: rulesErr } = await sb
      .from('tournament_rules_config')
      .select('*')
      .eq('tournament_id', tid)
      .maybeSingle();
    const defaultRules: TournamentRulesConfig = {
      tournamentId: tid,
      pairingFormat: 'swiss',
      totalRounds: Number((tour as { rounds?: string }).rounds?.replace(/\D/g, '') || 5),
      tiebreakOrder: ['buchholz', 'buchholz_cut1', 'sonneborn_berger', 'wins', 'black_games'],
      byePoints: 1.0,
      forfeitPoints: 1.0,
      lateEntryAllowed: false,
      rulesLocked: ((roundsData ?? []) as Array<Record<string, unknown>>).some(
        (r) => String(r.status ?? '') === 'in_progress' || Boolean(r.is_published)
      ),
      updatedAt: new Date().toISOString(),
    };
    const rulesConfig: TournamentRulesConfig =
      !rulesErr && rulesRow
        ? {
            tournamentId: tid,
            pairingFormat: String((rulesRow as Record<string, unknown>).pairing_format ?? 'swiss') as TournamentRulesConfig['pairingFormat'],
            totalRounds: Number((rulesRow as Record<string, unknown>).total_rounds ?? 5),
            tiebreakOrder: Array.isArray((rulesRow as Record<string, unknown>).tiebreak_order_json)
              ? ((rulesRow as Record<string, unknown>).tiebreak_order_json as string[])
              : defaultRules.tiebreakOrder,
            byePoints: Number((rulesRow as Record<string, unknown>).bye_points ?? 1),
            forfeitPoints: Number((rulesRow as Record<string, unknown>).forfeit_points ?? 1),
            lateEntryAllowed: Boolean((rulesRow as Record<string, unknown>).late_entry_allowed),
            rulesLocked: Boolean((rulesRow as Record<string, unknown>).rules_locked) || defaultRules.rulesLocked,
            lockedAt: (rulesRow as Record<string, unknown>).locked_at ? String((rulesRow as Record<string, unknown>).locked_at) : null,
            lockedBy: (rulesRow as Record<string, unknown>).locked_by ? String((rulesRow as Record<string, unknown>).locked_by) : null,
            updatedAt: String((rulesRow as Record<string, unknown>).updated_at ?? defaultRules.updatedAt),
          }
        : fb.rules[tid] ?? defaultRules;

    // Finalization (DB or fallback)
    const { data: finRow, error: finErr } = await sb
      .from('tournament_finalizations')
      .select('*')
      .eq('tournament_id', tid)
      .maybeSingle();
    const finalization: TournamentFinalizationRecord =
      !finErr && finRow
        ? {
            tournamentId: tid,
            isFinalized: Boolean((finRow as Record<string, unknown>).is_finalized),
            certificatesUnlocked: Boolean((finRow as Record<string, unknown>).certificates_unlocked),
            finalizedAt: (finRow as Record<string, unknown>).finalized_at ? String((finRow as Record<string, unknown>).finalized_at) : null,
            finalizedBy: (finRow as Record<string, unknown>).finalized_by ? String((finRow as Record<string, unknown>).finalized_by) : null,
            checklist: ((finRow as Record<string, unknown>).checklist_json ?? {}) as Record<string, boolean>,
            notes: (finRow as Record<string, unknown>).notes ? String((finRow as Record<string, unknown>).notes) : null,
            updatedAt: String((finRow as Record<string, unknown>).updated_at ?? ''),
          }
        : fb.finalizations[tid] ?? {
            tournamentId: tid,
            isFinalized: false,
            certificatesUnlocked: false,
            checklist: {},
            updatedAt: new Date().toISOString(),
          };

    // Arbiters & correction logs & verifications
    const { data: arbRows, error: arbErr } = await sb
      .from('arbiter_assignments')
      .select('*')
      .eq('tournament_id', tid)
      .order('created_at', { ascending: false });
    const arbiters: ArbiterAssignmentRecord[] =
      !arbErr && arbRows
        ? (arbRows as Array<Record<string, unknown>>).map((a) => ({
            id: String(a.id),
            tournamentId: tid,
            userId: a.user_id ? String(a.user_id) : null,
            staffEmail: String(a.staff_email),
            staffName: String(a.staff_name),
            arbiterRole: String(a.arbiter_role) as ArbiterAssignmentRecord['arbiterRole'],
            categoryKey: a.category_key ? String(a.category_key) : null,
            roundNumber: a.round_number ? Number(a.round_number) : null,
            boardFrom: a.board_from ? Number(a.board_from) : null,
            boardTo: a.board_to ? Number(a.board_to) : null,
            assignedBy: a.assigned_by ? String(a.assigned_by) : null,
            isActive: Boolean(a.is_active),
            createdAt: String(a.created_at ?? ''),
          }))
        : fb.arbiters.filter((a) => a.tournamentId === tid);

    const { data: corrRows, error: corrErr } = await sb
      .from('result_correction_logs')
      .select('*')
      .eq('tournament_id', tid)
      .order('created_at', { ascending: false })
      .limit(100);
    const correctionLogs: ResultCorrectionLogRecord[] =
      !corrErr && corrRows
        ? (corrRows as Array<Record<string, unknown>>).map((c) => ({
            id: String(c.id),
            tournamentId: tid,
            roundId: String(c.round_id),
            pairingId: String(c.pairing_id),
            previousResult: c.previous_result ? String(c.previous_result) : null,
            newResult: String(c.new_result),
            reason: String(c.reason),
            changedBy: c.changed_by ? String(c.changed_by) : null,
            changedByEmail: c.changed_by_email ? String(c.changed_by_email) : null,
            createdAt: String(c.created_at ?? ''),
          }))
        : fb.corrections.filter((c) => c.tournamentId === tid);

    const { data: verifRows, error: verifErr } = await sb
      .from('seating_verifications')
      .select('*')
      .eq('tournament_id', tid)
      .order('created_at', { ascending: false })
      .limit(150);
    const seatingVerifications: SeatingVerificationRecord[] =
      !verifErr && verifRows
        ? (verifRows as Array<Record<string, unknown>>).map((v) => ({
            id: String(v.id),
            tournamentId: tid,
            roundId: String(v.round_id),
            pairingId: String(v.pairing_id),
            tableId: String(v.table_id),
            tableCode: String(v.table_code),
            sideVerified: String(v.side_verified) as SeatingVerificationRecord['sideVerified'],
            playerRegistrationId: v.player_registration_id ? String(v.player_registration_id) : null,
            verifiedBy: v.verified_by ? String(v.verified_by) : null,
            verifiedByEmail: v.verified_by_email ? String(v.verified_by_email) : null,
            issueReason: v.issue_reason ? String(v.issue_reason) : null,
            notes: v.notes ? String(v.notes) : null,
            createdAt: String(v.created_at ?? ''),
          }))
        : fb.verifications.filter((v) => v.tournamentId === tid);

    const regs = (regsData ?? []) as Array<Record<string, unknown>>;
    const activeRegs = regs
      .filter(
        (r) =>
          r.payment_status !== 'cancelled' &&
          r.payment_status !== 'refunded' &&
          r.registration_status !== 'cancelled' &&
          r.registration_status !== 'rejected' &&
          !r.is_waitlisted
      )
      .map((r) => ({
        id: String(r.id),
        playerName: String(r.player_name ?? ''),
        ckcPlayerId: r.ckc_player_id ? String(r.ckc_player_id) : null,
      }));
    const pairings = (pairingsData ?? []) as Array<Record<string, unknown>>;
    const enginePairings: EnginePairingInput[] = pairings.map((p) => ({
      id: String(p.id),
      roundNumber: Number(p.round_number),
      boardNumber: Number(p.board_number),
      whiteRegistrationId: p.white_registration_id ? String(p.white_registration_id) : null,
      whitePlayerName: String(p.white_player_name ?? ''),
      whiteCkcId: p.white_ckc_id ? String(p.white_ckc_id) : null,
      blackRegistrationId: p.black_registration_id ? String(p.black_registration_id) : null,
      blackPlayerName: p.black_player_name ? String(p.black_player_name) : null,
      blackCkcId: p.black_ckc_id ? String(p.black_ckc_id) : null,
      isBye: Boolean(p.is_bye),
      result: String(p.result ?? 'pending'),
      whitePoints: Number(p.white_points ?? 0),
      blackPoints: Number(p.black_points ?? 0),
    }));
    const standings = computeCategoryStandings(activeRegs, enginePairings);

    const rounds = (roundsData ?? []) as Array<Record<string, unknown>>;
    const activeRound = rounds[rounds.length - 1] ?? null;
    const activeRoundId = activeRound ? String(activeRound.id) : '';
    const activeRoundPairings = pairings.filter((p) => String(p.round_id) === activeRoundId);

    const assignByPairing = new Map(assignments.map((a) => [a.pairingId, a]));
    const enrichedPairings = pairings.map((p) => {
      const a = assignByPairing.get(String(p.id));
      return {
        ...p,
        tableId: a?.tableId ?? (p.table_id ? String(p.table_id) : null),
        tableCode: a?.tableCode ?? (p.table_code ? String(p.table_code) : null),
        whitePresent: a?.whitePresent ?? false,
        blackPresent: a?.blackPresent ?? false,
        matchStatus: a?.matchStatus ?? (p.result !== 'pending' ? 'result_recorded' : 'awaiting_players'),
      };
    });

    return json({
      tournament: tour,
      categories: cats ?? [],
      rulesConfig,
      finalization,
      arbiters,
      rounds,
      pairings: enrichedPairings,
      standings,
      correctionLogs,
      incidents: incidentsData ?? [],
      tables,
      tableAssignments: assignments,
      seatingVerifications,
      participants: regs,
      liveStats: {
        eligiblePlayers: activeRegs.length,
        checkedInPlayers: regs.filter((r) => r.attendance_status === 'present').length,
        roundsGenerated: rounds.length,
        pendingResultsCurrentRound: activeRoundPairings.filter((p) => p.result === 'pending').length,
        completedResultsCurrentRound: activeRoundPairings.filter((p) => p.result !== 'pending').length,
        tablesConfigured: tables.length,
        tablesSeatedCurrentRound: assignments.filter((a) => a.roundId === activeRoundId).length,
        bothPresentCount: assignments.filter(
          (a) => a.roundId === activeRoundId && a.whitePresent && a.blackPresent
        ).length,
        flaggedIssuesCount: assignments.filter(
          (a) => a.roundId === activeRoundId && a.matchStatus === 'issue_flagged'
        ).length,
      },
    });
  }

  // 2. SAVE TOURNAMENT RULES CONFIG (Locked once R1 starts unless explicit override)
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/rules-config') && method === 'PUT') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/rules-config', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { data: rounds } = await sb
      .from('tournament_rounds')
      .select('id, status, is_published')
      .eq('tournament_id', tid);
    const r1Started = ((rounds ?? []) as Array<Record<string, unknown>>).some(
      (r) => Boolean(r.is_published) || String(r.status ?? '') === 'in_progress' || String(r.status ?? '') === 'completed'
    );
    if (r1Started && !b.overrideUnlock) {
      return json(
        {
          error:
            'Tournament configuration is locked because rounds have already started. Pass overrideUnlock with an audit reason if an authorized Chief Arbiter adjustment is needed.',
        },
        409
      );
    }
    const nowIso = new Date().toISOString();
    const nextRules: TournamentRulesConfig = {
      tournamentId: tid,
      pairingFormat: (['swiss', 'round_robin', 'knockout'].includes(String(b.pairingFormat))
        ? String(b.pairingFormat)
        : 'swiss') as TournamentRulesConfig['pairingFormat'],
      totalRounds: Math.max(1, Math.min(20, Number(b.totalRounds ?? 5))),
      tiebreakOrder: Array.isArray(b.tiebreakOrder)
        ? b.tiebreakOrder.map(String)
        : ['buchholz', 'buchholz_cut1', 'sonneborn_berger', 'wins', 'black_games'],
      byePoints: Number(b.byePoints ?? 1.0),
      forfeitPoints: Number(b.forfeitPoints ?? 1.0),
      lateEntryAllowed: Boolean(b.lateEntryAllowed),
      rulesLocked: b.rulesLocked !== undefined ? Boolean(b.rulesLocked) : r1Started,
      lockedAt: r1Started ? nowIso : null,
      lockedBy: r1Started ? auth.email : null,
      updatedAt: nowIso,
    };

    const { error } = await sb.from('tournament_rules_config').upsert({
      tournament_id: tid,
      pairing_format: nextRules.pairingFormat,
      total_rounds: nextRules.totalRounds,
      tiebreak_order_json: nextRules.tiebreakOrder,
      bye_points: nextRules.byePoints,
      forfeit_points: nextRules.forfeitPoints,
      late_entry_allowed: nextRules.lateEntryAllowed,
      rules_locked: nextRules.rulesLocked,
      locked_at: nextRules.lockedAt,
      locked_by: nextRules.lockedBy,
      updated_at: nowIso,
    });
    if (error && isMissingRelation(error)) {
      const fb = await readFallback(sb);
      fb.rules[tid] = nextRules;
      await writeFallback(sb, fb);
    } else if (error) {
      return json({ error: error.message }, 400);
    }

    await writeArbiterAudit(
      sb,
      auth,
      'arbiter.rules_updated',
      'tournament',
      tid,
      `Updated tournament rules (${nextRules.pairingFormat}, ${nextRules.totalRounds} rounds)${b.overrideReason ? ` — Override reason: ${String(b.overrideReason)}` : ''}`
    );
    return json({ ok: true, rulesConfig: nextRules });
  }

  // 3. ARBITER ROLE ASSIGNMENTS
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/arbiters') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/arbiters', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const staffEmail = String(b.staffEmail ?? '').trim().toLowerCase();
    const staffName = String(b.staffName ?? '').trim() || staffEmail;
    const arbiterRole = String(b.arbiterRole ?? 'sector_arbiter').trim() as ArbiterAssignmentRecord['arbiterRole'];
    if (!staffEmail) return json({ error: 'Staff email is required.' }, 400);

    const { data: u } = await sb.from('users').select('id, full_name').eq('email', staffEmail).maybeSingle();
    const rec: ArbiterAssignmentRecord = {
      id: `arb_${crypto.randomUUID().slice(0, 10)}`,
      tournamentId: tid,
      userId: (u as { id?: string } | null)?.id ?? null,
      staffEmail,
      staffName: (u as { full_name?: string } | null)?.full_name ?? staffName,
      arbiterRole,
      categoryKey: b.categoryKey ? String(b.categoryKey) : null,
      roundNumber: b.roundNumber ? Number(b.roundNumber) : null,
      boardFrom: b.boardFrom ? Number(b.boardFrom) : null,
      boardTo: b.boardTo ? Number(b.boardTo) : null,
      assignedBy: auth.email,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const { error } = await sb.from('arbiter_assignments').insert({
      id: rec.id,
      tournament_id: tid,
      user_id: rec.userId,
      staff_email: rec.staffEmail,
      staff_name: rec.staffName,
      arbiter_role: rec.arbiterRole,
      category_key: rec.categoryKey,
      round_number: rec.roundNumber,
      board_from: rec.boardFrom,
      board_to: rec.boardTo,
      assigned_by: rec.assignedBy,
      is_active: true,
      created_at: rec.createdAt,
    });
    if (error && isMissingRelation(error)) {
      const fb = await readFallback(sb);
      fb.arbiters.unshift(rec);
      await writeFallback(sb, fb);
    } else if (error) {
      return json({ error: error.message }, 400);
    }
    await writeArbiterAudit(sb, auth, 'arbiter.assigned', 'tournament', tid, `Assigned ${rec.staffName} (${rec.arbiterRole})`);
    return json({ ok: true, arbiter: rec }, 201);
  }

  if (path.startsWith('/api/admin/tournaments/') && path.includes('/arbiters/') && method === 'DELETE') {
    const assignmentId = decodeURIComponent(path.split('/arbiters/')[1] ?? '').trim();
    const { error } = await sb.from('arbiter_assignments').delete().eq('id', assignmentId);
    if (error && isMissingRelation(error)) {
      const fb = await readFallback(sb);
      fb.arbiters = fb.arbiters.filter((a) => a.id !== assignmentId);
      await writeFallback(sb, fb);
    }
    return json({ ok: true });
  }

  // 4. ROUND LIFECYCLE CONTROL
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/lifecycle') && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      roundId?: string;
      action?: 'start_round' | 'lock_pairings' | 'complete_round' | 'publish' | 'unpublish';
      forceComplete?: boolean;
      reason?: string;
    };
    const roundId = String(b.roundId ?? '').trim();
    const action = String(b.action ?? '').trim();
    if (!roundId || !action) return json({ error: 'roundId and action are required.' }, 400);

    const { data: round } = await sb.from('tournament_rounds').select('*').eq('id', roundId).maybeSingle();
    if (!round) return json({ error: 'Round not found.' }, 404);
    const { data: pairings } = await sb.from('tournament_pairings').select('*').eq('round_id', roundId);
    const pairList = (pairings ?? []) as Array<Record<string, unknown>>;
    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = { updated_by: auth.email };

    if (action === 'start_round') {
      updates.status = 'in_progress';
      updates.is_published = true;
      updates.started_at = nowIso;
    } else if (action === 'lock_pairings') {
      updates.status = 'locked';
      updates.locked_at = nowIso;
    } else if (action === 'complete_round') {
      const pending = pairList.filter((p) => p.result === 'pending');
      if (pending.length > 0 && !b.forceComplete) {
        return json(
          { error: `${pending.length} board(s) still have pending results. Complete all results before closing round.` },
          400
        );
      }
      updates.status = 'completed';
      updates.completed_at = nowIso;
    } else if (action === 'publish') {
      updates.is_published = true;
      if (String((round as Record<string, unknown>).status ?? '') === 'draft') {
        updates.status = 'published';
      }
    } else if (action === 'unpublish') {
      updates.is_published = false;
      updates.status = 'draft';
    } else {
      return json({ error: 'Unsupported round lifecycle action.' }, 400);
    }

    let { error } = await sb.from('tournament_rounds').update(updates).eq('id', roundId);
    if (error && isMissingRelation(error)) {
      const safeUpd: Record<string, unknown> = {};
      if (updates.status !== undefined) safeUpd.status = updates.status;
      if (updates.is_published !== undefined) safeUpd.is_published = updates.is_published;
      const retry = await sb.from('tournament_rounds').update(safeUpd).eq('id', roundId);
      error = retry.error;
    }
    if (error) return json({ error: error.message }, 400);

    // Send Push Notifications automatically when starting/publishing round
    if (action === 'start_round' || action === 'publish') {
      const regIds = new Set<string>();
      for (const p of pairList) {
        if (p.white_registration_id) regIds.add(String(p.white_registration_id));
        if (p.black_registration_id) regIds.add(String(p.black_registration_id));
      }
      if (regIds.size > 0) {
        const { data: regs } = await sb
          .from('tournament_registrations')
          .select('user_id')
          .in('id', Array.from(regIds));
        const userIds = Array.from(
          new Set(
            ((regs ?? []) as Array<Record<string, unknown>>)
              .map((r) => r.user_id)
              .filter(Boolean)
              .map(String)
          )
        );
        const rn = Number((round as Record<string, unknown>).round_number ?? 1);
        await dispatchSystemPush(sb, {
          userIds,
          title: action === 'start_round' ? `Round ${rn} Started — Take Your Seat` : `Round ${rn} Pairings Published`,
          message: `Open CKC Live Pairings & Seating to see your board color, opponent, and assigned physical Table QR card.`,
          category: action === 'start_round' ? 'round_start_reminder' : 'pairing_announcement',
          destinationScreen: '/(player)/live',
          actorEmail: auth.email,
        });
      }
    }

    await writeArbiterAudit(sb, auth, `round.${action}`, 'tournament_round', roundId, `Round lifecycle -> ${action}${b.reason ? `: ${b.reason}` : ''}`);
    return json({ ok: true });
  }

  // 5. AUTHORITATIVE RESULT ENTRY + CORRECTION AUDIT TRAIL
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/correction') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/correction', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as {
      pairingId?: string;
      result?: PairingResult;
      reason?: string;
      notes?: string;
    };
    const pairingId = String(b.pairingId ?? '').trim();
    const nextResult = String(b.result ?? '').trim() as PairingResult;
    if (!pairingId || !['pending', '1-0', '0-1', '0.5-0.5', '1-0F', '0-1F', 'bye'].includes(nextResult)) {
      return json({ error: 'Valid pairingId and official chess result code are required.' }, 400);
    }

    const { data: cur } = await sb.from('tournament_pairings').select('*').eq('id', pairingId).maybeSingle();
    if (!cur) return json({ error: 'Pairing not found.' }, 404);
    const curRow = cur as Record<string, unknown>;
    const prevResult = String(curRow.result ?? 'pending');
    const isCorrection = prevResult !== 'pending' && prevResult !== nextResult;
    const reason = String(b.reason ?? '').trim();
    if (isCorrection && reason.length < 3) {
      return json({ error: 'Correction reason is required when modifying an already submitted result.' }, 400);
    }

    const pts = resultToPoints(nextResult);
    const nowIso = new Date().toISOString();
    const { data: updated, error } = await sb
      .from('tournament_pairings')
      .update({
        result: nextResult,
        white_points: pts.white,
        black_points: pts.black,
        notes: b.notes !== undefined ? String(b.notes) : curRow.notes,
        updated_at: nowIso,
      })
      .eq('id', pairingId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    // Log correction audit if modified after prior score
    if (isCorrection) {
      const logRec: ResultCorrectionLogRecord = {
        id: `corr_${crypto.randomUUID().slice(0, 10)}`,
        tournamentId: tid,
        roundId: String(curRow.round_id),
        pairingId,
        previousResult: prevResult,
        newResult: nextResult,
        reason,
        changedBy: auth.sub,
        changedByEmail: auth.email,
        createdAt: nowIso,
      };
      const { error: corrErr } = await sb.from('result_correction_logs').insert({
        id: logRec.id,
        tournament_id: tid,
        round_id: logRec.roundId,
        pairing_id: pairingId,
        previous_result: prevResult,
        new_result: nextResult,
        reason,
        changed_by: auth.sub,
        changed_by_email: auth.email,
        created_at: nowIso,
      });
      if (corrErr && isMissingRelation(corrErr)) {
        const fb = await readFallback(sb);
        fb.corrections.unshift(logRec);
        await writeFallback(sb, fb);
      }
      await writeArbiterAudit(sb, auth, 'pairing.result_corrected', 'tournament_pairing', pairingId, `Changed result ${prevResult} -> ${nextResult}. Reason: ${reason}`);
    }

    // Update assignment match status too
    const nextMatchStatus = nextResult === 'pending' ? 'in_progress' : 'result_recorded';
    const { error: aErr } = await sb
      .from('round_table_assignments')
      .update({ match_status: nextMatchStatus, updated_at: nowIso })
      .eq('pairing_id', pairingId);
    if (aErr && isMissingRelation(aErr)) {
      const fb = await readFallback(sb);
      const a = fb.assignments.find((x) => x.pairingId === pairingId);
      if (a) {
        a.matchStatus = nextMatchStatus;
        a.updatedAt = nowIso;
        await writeFallback(sb, fb);
      }
    }

    return json({ ok: true, pairing: updated });
  }

  // 6. TOURNAMENT FINALISATION & CERTIFICATE UNLOCK GATE
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/finalise') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/finalise', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as {
      unlockCertificates?: boolean;
      notes?: string;
      force?: boolean;
    };

    const [{ data: pairings }, { data: incidents }] = await Promise.all([
      sb.from('tournament_pairings').select('id, result').eq('tournament_id', tid),
      sb.from('tournament_incidents').select('id, status').eq('tournament_id', tid),
    ]);

    const pendingBoards = ((pairings ?? []) as Array<Record<string, unknown>>).filter(
      (p) => p.result === 'pending'
    ).length;
    const openIncidents = ((incidents ?? []) as Array<Record<string, unknown>>).filter(
      (i) => i.status === 'open' || i.status === 'under_review'
    ).length;

    if ((pendingBoards > 0 || openIncidents > 0) && !b.force) {
      return json(
        {
          error: `Cannot finalise: ${pendingBoards} pending board result(s) and ${openIncidents} open arbiter incident(s) remain.`,
          checklist: {
            allResultsEntered: pendingBoards === 0,
            noOpenIncidents: openIncidents === 0,
          },
        },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const rec: TournamentFinalizationRecord = {
      tournamentId: tid,
      isFinalized: true,
      certificatesUnlocked: b.unlockCertificates !== false,
      finalizedAt: nowIso,
      finalizedBy: auth.email,
      checklist: {
        allResultsEntered: pendingBoards === 0,
        noOpenIncidents: openIncidents === 0,
        standingsVerified: true,
      },
      notes: b.notes ? String(b.notes) : null,
      updatedAt: nowIso,
    };

    const { error } = await sb.from('tournament_finalizations').upsert({
      tournament_id: tid,
      is_finalized: true,
      certificates_unlocked: rec.certificatesUnlocked,
      finalized_at: nowIso,
      finalized_by: auth.email,
      checklist_json: rec.checklist,
      notes: rec.notes,
      updated_at: nowIso,
    });
    if (error && isMissingRelation(error)) {
      const fb = await readFallback(sb);
      fb.finalizations[tid] = rec;
      await writeFallback(sb, fb);
    }
    await sb
      .from('tournaments')
      .update({ status: 'completed', updated_at: nowIso })
      .eq('id', tid);

    await writeArbiterAudit(sb, auth, 'tournament.finalised', 'tournament', tid, `Finalised tournament & unlocked certificates.`);
    return json({ ok: true, finalization: rec });
  }

  // 7. PHYSICAL TABLES MANAGEMENT (GET, BULK GENERATE, PATCH/REGENERATE QR)
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/tables') && method === 'GET') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/tables', '')
    ).trim();
    const [tables, assignments] = await Promise.all([
      getTablesForTournament(sb, tid),
      getAssignmentsForTournament(sb, tid),
    ]);
    return json({ tables, assignments });
  }

  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/tables/generate') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/tables/generate', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as {
      count?: number;
      startNumber?: number;
      hallZone?: string;
      prefix?: string;
      boardCapacity?: number;
    };
    const count = Math.max(1, Math.min(200, Number(b.count ?? 20)));
    const existing = await getTablesForTournament(sb, tid);
    const maxNum = existing.reduce((m, t) => Math.max(m, t.tableNumber), 0);
    const startNumber = b.startNumber ? Math.max(1, Number(b.startNumber)) : maxNum + 1;
    const prefix = String(b.prefix ?? 'Table').trim() || 'Table';
    const hallZone = String(b.hallZone ?? 'Main Playing Hall').trim() || 'Main Playing Hall';
    const boardCapacity = Math.max(1, Math.min(4, Number(b.boardCapacity ?? 1)));
    const nowIso = new Date().toISOString();

    const newTables: TournamentTableRecord[] = [];
    for (let i = 0; i < count; i += 1) {
      const num = startNumber + i;
      if (existing.some((e) => e.tableNumber === num)) continue;
      const padded = String(num).padStart(3, '0');
      const tableCode = `${prefix} ${padded}`;
      const qrToken = `tbl_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      newTables.push({
        id: `tbt_${crypto.randomUUID().slice(0, 10)}`,
        tournamentId: tid,
        tableNumber: num,
        tableCode,
        displayLabel: `${tableCode} — ${hallZone}`,
        hallZone,
        boardCapacity,
        status: 'available',
        qrToken,
        qrPayload: buildTableQrPayload(tid, qrToken),
        isActive: true,
        notes: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (newTables.length > 0) {
      const { error } = await sb.from('tournament_tables').insert(
        newTables.map((t) => ({
          id: t.id,
          tournament_id: t.tournamentId,
          table_number: t.tableNumber,
          table_code: t.tableCode,
          display_label: t.displayLabel,
          hall_zone: t.hallZone,
          board_capacity: t.boardCapacity,
          status: t.status,
          qr_token: t.qrToken,
          is_active: true,
          created_at: nowIso,
          updated_at: nowIso,
        }))
      );
      if (error && isMissingRelation(error)) {
        const fb = await readFallback(sb);
        fb.tables.push(...newTables);
        await writeFallback(sb, fb);
      } else if (error) {
        return json({ error: error.message }, 400);
      }
    }

    await writeArbiterAudit(sb, auth, 'tables.generated', 'tournament', tid, `Generated ${newTables.length} permanent Table QR units (${hallZone})`);
    return json({ ok: true, createdCount: newTables.length, tables: await getTablesForTournament(sb, tid) }, 201);
  }

  if (path.startsWith('/api/admin/tables/') && method === 'PATCH') {
    const tableId = decodeURIComponent(path.replace('/api/admin/tables/', '')).trim();
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const dbUpdates: Record<string, unknown> = { updated_at: nowIso };
    let newToken: string | null = null;
    if (b.displayLabel !== undefined) dbUpdates.display_label = String(b.displayLabel).trim();
    if (b.hallZone !== undefined) dbUpdates.hall_zone = String(b.hallZone).trim();
    if (b.status !== undefined) dbUpdates.status = String(b.status).trim();
    if (b.isActive !== undefined) dbUpdates.is_active = Boolean(b.isActive);
    if (b.notes !== undefined) dbUpdates.notes = String(b.notes);
    if (b.regenerateQr) {
      newToken = `tbl_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      dbUpdates.qr_token = newToken;
    }

    const { data, error } = await sb
      .from('tournament_tables')
      .update(dbUpdates)
      .eq('id', tableId)
      .select('*')
      .maybeSingle();
    if (error && isMissingRelation(error)) {
      const fb = await readFallback(sb);
      const t = fb.tables.find((x) => x.id === tableId);
      if (!t) return json({ error: 'Table not found.' }, 404);
      if (b.displayLabel !== undefined) t.displayLabel = String(b.displayLabel).trim();
      if (b.hallZone !== undefined) t.hallZone = String(b.hallZone).trim();
      if (b.status !== undefined) t.status = String(b.status) as TournamentTableRecord['status'];
      if (b.isActive !== undefined) t.isActive = Boolean(b.isActive);
      if (b.notes !== undefined) t.notes = String(b.notes);
      if (newToken) {
        t.qrToken = newToken;
        t.qrPayload = buildTableQrPayload(t.tournamentId, newToken);
      }
      t.updatedAt = nowIso;
      await writeFallback(sb, fb);
      return json({ ok: true, table: t });
    }
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, table: data });
  }

  // 8. AUTOMATIC ROUND-TO-TABLE ALLOCATION (AND MANUAL OVERRIDE / SWAP)
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/allocate-tables') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/allocate-tables', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as {
      roundId?: string;
      notifyPlayers?: boolean;
    };
    const roundId = String(b.roundId ?? '').trim();
    if (!roundId) return json({ error: 'roundId is required.' }, 400);

    const [{ data: round }, { data: pairings }, tables, existingAssigns] = await Promise.all([
      sb.from('tournament_rounds').select('*').eq('id', roundId).maybeSingle(),
      sb
        .from('tournament_pairings')
        .select('*')
        .eq('round_id', roundId)
        .order('board_number', { ascending: true }),
      getTablesForTournament(sb, tid),
      getAssignmentsForTournament(sb, tid),
    ]);
    if (!round) return json({ error: 'Round not found.' }, 404);

    const usableTables = tables.filter(
      (t) => t.isActive && t.status !== 'unavailable' && t.status !== 'maintenance'
    );
    const activeBoards = ((pairings ?? []) as Array<Record<string, unknown>>).filter(
      (p) => !p.is_bye
    );
    if (usableTables.length < activeBoards.length) {
      return json(
        {
          error: `Need at least ${activeBoards.length} active available tables, found ${usableTables.length}. Generate additional physical tables first.`,
        },
        400
      );
    }

    const roundNumber = Number((round as Record<string, unknown>).round_number ?? 1);
    const categoryKey = String((round as Record<string, unknown>).category_key ?? 'open');
    const nowIso = new Date().toISOString();

    // Prevent collisions: remove previous allocations ONLY for this exact roundId
    const { error: delErr } = await sb
      .from('round_table_assignments')
      .delete()
      .eq('round_id', roundId);

    const fb = await readFallback(sb);
    const newAssignments: RoundTableAssignmentRecord[] = activeBoards.map((p, idx) => {
      const tbl = usableTables[idx]!;
      return {
        id: `rta_${crypto.randomUUID().slice(0, 10)}`,
        tournamentId: tid,
        categoryKey,
        roundId,
        roundNumber,
        pairingId: String(p.id),
        tableId: tbl.id,
        tableCode: tbl.tableCode,
        whiteRegistrationId: p.white_registration_id ? String(p.white_registration_id) : null,
        blackRegistrationId: p.black_registration_id ? String(p.black_registration_id) : null,
        whitePresent: false,
        blackPresent: false,
        matchStatus: 'awaiting_players',
        assignedBy: auth.email,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    if (delErr && isMissingRelation(delErr)) {
      fb.assignments = [
        ...fb.assignments.filter((a) => a.roundId !== roundId),
        ...newAssignments,
      ];
      await writeFallback(sb, fb);
    } else {
      await sb.from('round_table_assignments').insert(
        newAssignments.map((a) => ({
          id: a.id,
          tournament_id: a.tournamentId,
          category_key: a.categoryKey,
          round_id: a.roundId,
          round_number: a.roundNumber,
          pairing_id: a.pairingId,
          table_id: a.tableId,
          table_code: a.tableCode,
          white_registration_id: a.whiteRegistrationId,
          black_registration_id: a.blackRegistrationId,
          white_present: false,
          black_present: false,
          match_status: 'awaiting_players',
          assigned_by: auth.email,
          created_at: nowIso,
          updated_at: nowIso,
        }))
      );
      // Also store backup in fallback just in case tables partially migrated
      fb.assignments = [
        ...fb.assignments.filter((a) => a.roundId !== roundId),
        ...newAssignments,
      ];
      await writeFallback(sb, fb).catch(() => undefined);
    }

    // Denormalize onto tournament_pairings when columns exist
    for (const a of newAssignments) {
      const tbl = usableTables.find((t) => t.id === a.tableId);
      await sb
        .from('tournament_pairings')
        .update({
          table_id: a.tableId,
          table_code: a.tableCode,
          table_number: tbl?.tableNumber ?? null,
          table_zone: tbl?.hallZone ?? null,
        })
        .eq('id', a.pairingId)
        .then(() => undefined, () => undefined);
    }

    if (b.notifyPlayers) {
      const regIds = new Set<string>();
      for (const a of newAssignments) {
        if (a.whiteRegistrationId) regIds.add(a.whiteRegistrationId);
        if (a.blackRegistrationId) regIds.add(a.blackRegistrationId);
      }
      if (regIds.size > 0) {
        const { data: regs } = await sb
          .from('tournament_registrations')
          .select('user_id')
          .in('id', Array.from(regIds));
        const userIds = Array.from(
          new Set(((regs ?? []) as Array<Record<string, unknown>>).map((r) => r.user_id).filter(Boolean).map(String))
        );
        await dispatchSystemPush(sb, {
          userIds,
          title: `Round ${roundNumber} Table Seating Assigned`,
          message: `Tables have been allocated for Round ${roundNumber}. Check your My Match & Seating card for your Table number and piece colour.`,
          category: 'pairing_announcement',
          destinationScreen: '/(player)/live',
          actorEmail: auth.email,
        });
      }
    }

    void existingAssigns;
    await writeArbiterAudit(sb, auth, 'seating.round_allocated', 'tournament_round', roundId, `Auto-allocated ${newAssignments.length} pairings onto permanent physical tables.`);
    return json({ ok: true, assignedCount: newAssignments.length, assignments: newAssignments });
  }

  // Manual reassign single pairing to another table in the same round
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/assign-table') && method === 'POST') {
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/assign-table', '')
    ).trim();
    const b = (await request.json().catch(() => ({}))) as { pairingId?: string; tableId?: string };
    const pairingId = String(b.pairingId ?? '').trim();
    const tableId = String(b.tableId ?? '').trim();
    if (!pairingId || !tableId) return json({ error: 'pairingId and tableId are required.' }, 400);

    const [{ data: pairing }, tables, existingAssigns] = await Promise.all([
      sb.from('tournament_pairings').select('*').eq('id', pairingId).maybeSingle(),
      getTablesForTournament(sb, tid),
      getAssignmentsForTournament(sb, tid),
    ]);
    if (!pairing) return json({ error: 'Pairing not found.' }, 404);
    const tbl = tables.find((t) => t.id === tableId);
    if (!tbl || !tbl.isActive || tbl.status === 'maintenance' || tbl.status === 'unavailable') {
      return json({ error: 'Target physical table is unavailable or in maintenance.' }, 400);
    }

    const roundId = String((pairing as Record<string, unknown>).round_id);
    const conflict = existingAssigns.find(
      (a) => a.roundId === roundId && a.tableId === tableId && a.pairingId !== pairingId
    );
    if (conflict) {
      return json(
        { error: `${tbl.tableCode} is already occupied in this round by another pairing. Reassign that board first.` },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const rec: RoundTableAssignmentRecord = {
      id: `rta_${crypto.randomUUID().slice(0, 10)}`,
      tournamentId: tid,
      categoryKey: String((pairing as Record<string, unknown>).category_key ?? 'open'),
      roundId,
      roundNumber: Number((pairing as Record<string, unknown>).round_number ?? 1),
      pairingId,
      tableId: tbl.id,
      tableCode: tbl.tableCode,
      whiteRegistrationId: (pairing as Record<string, unknown>).white_registration_id
        ? String((pairing as Record<string, unknown>).white_registration_id)
        : null,
      blackRegistrationId: (pairing as Record<string, unknown>).black_registration_id
        ? String((pairing as Record<string, unknown>).black_registration_id)
        : null,
      whitePresent: false,
      blackPresent: false,
      matchStatus: 'awaiting_players',
      assignedBy: auth.email,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const { error } = await sb.from('round_table_assignments').upsert(
      {
        id: rec.id,
        tournament_id: tid,
        category_key: rec.categoryKey,
        round_id: roundId,
        round_number: rec.roundNumber,
        pairing_id: pairingId,
        table_id: tbl.id,
        table_code: tbl.tableCode,
        white_registration_id: rec.whiteRegistrationId,
        black_registration_id: rec.blackRegistrationId,
        white_present: false,
        black_present: false,
        match_status: 'awaiting_players',
        assigned_by: auth.email,
        created_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'pairing_id' }
    );
    const fb = await readFallback(sb);
    fb.assignments = [...fb.assignments.filter((a) => a.pairingId !== pairingId), rec];
    await writeFallback(sb, fb);
    if (error && !isMissingRelation(error)) return json({ error: error.message }, 400);

    await sb
      .from('tournament_pairings')
      .update({
        table_id: tbl.id,
        table_code: tbl.tableCode,
        table_number: tbl.tableNumber,
        table_zone: tbl.hallZone,
      })
      .eq('id', pairingId)
      .then(() => undefined, () => undefined);

    return json({ ok: true, assignment: rec });
  }

  // 9. STAFF TABLE QR RESOLVER (Permanent Table QR + Player Pass QR Lookup)
  if (path === '/api/staff/table-qr/resolve' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      qrCode?: string;
      tournamentId?: string;
      roundId?: string;
    };
    const rawCode = String(b.qrCode ?? '').trim();
    if (!rawCode) return json({ error: 'Scan or enter a QR code first.' }, 400);

    const parsed = extractQrTokenFromInput(rawCode);
    const allTables = await getAllTablesAcrossTournaments(sb);
    let table: TournamentTableRecord | undefined;

    if (parsed.qrToken) {
      table = allTables.find((t) => t.qrToken === parsed.qrToken);
    } else if (parsed.tableCode) {
      table = allTables.find(
        (t) =>
          t.tableCode.toLowerCase() === parsed.tableCode!.toLowerCase() &&
          (!b.tournamentId || t.tournamentId === b.tournamentId)
      );
    }

    // If not a Table QR, check if staff scanned a Player Entry Pass / CKC ID!
    if (!table) {
      const cleanPlayerQuery = rawCode.toUpperCase();
      let regQ = sb.from('tournament_registrations').select('*');
      if (b.tournamentId) regQ = regQ.eq('tournament_id', b.tournamentId);
      const { data: regRows } = await regQ;
      const regMatch = ((regRows ?? []) as Array<Record<string, unknown>>).find(
        (r) =>
          String(r.id ?? '').toLowerCase() === rawCode.toLowerCase() ||
          String(r.ckc_player_id ?? '').toUpperCase() === cleanPlayerQuery
      );
      if (!regMatch) {
        return json({ error: `No physical Table QR or Player Pass matched "${rawCode}".` }, 404);
      }

      const cards = await getPlayerLiveSeatingCards(sb, [String(regMatch.id)]);
      return json({
        scanKind: 'player_pass',
        registration: regMatch,
        seatingCard: cards[0] ?? null,
      });
    }

    // Found physical Table QR! Resolve active round assignment for this table
    const assignments = await getAssignmentsForTournament(sb, table.tournamentId);
    const tableAssigns = assignments.filter(
      (a) => a.tableId === table!.id && (!b.roundId || a.roundId === b.roundId)
    );

    const { data: tourRounds } = await sb
      .from('tournament_rounds')
      .select('*')
      .eq('tournament_id', table.tournamentId)
      .order('round_number', { ascending: false });
    const roundMap = new Map(
      ((tourRounds ?? []) as Array<Record<string, unknown>>).map((r) => [String(r.id), r])
    );

    // Pick assignment from latest published/active round first
    const chosen =
      tableAssigns.find((a) => {
        const rnd = roundMap.get(a.roundId);
        return rnd && (rnd.is_published || rnd.status === 'in_progress' || rnd.status === 'paired');
      }) ?? tableAssigns[0] ?? null;

    let pairing: Record<string, unknown> | null = null;
    if (chosen) {
      const { data: p } = await sb
        .from('tournament_pairings')
        .select('*')
        .eq('id', chosen.pairingId)
        .maybeSingle();
      pairing = (p as Record<string, unknown> | null) ?? null;
    }

    return json({
      scanKind: 'table_qr',
      table,
      assignment: chosen,
      round: chosen ? roundMap.get(chosen.roundId) ?? null : null,
      pairing,
    });
  }

  // 10. STAFF ROUND-WISE SEATING VERIFICATION & MISMATCH/ISSUE FLAGGING
  if (path === '/api/staff/table-qr/verify-seating' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      tableId?: string;
      pairingId?: string;
      roundId?: string;
      side?: 'white' | 'black' | 'both' | 'issue';
      scannedPlayerCode?: string;
      issueReason?: string;
      notes?: string;
    };
    const tableId = String(b.tableId ?? '').trim();
    const pairingId = String(b.pairingId ?? '').trim();
    const roundId = String(b.roundId ?? '').trim();
    const side = String(b.side ?? 'both') as 'white' | 'black' | 'both' | 'issue';
    if (!tableId || !pairingId || !roundId) {
      return json({ error: 'tableId, pairingId, and roundId are required.' }, 400);
    }

    const [{ data: pairing }, fb] = await Promise.all([
      sb.from('tournament_pairings').select('*').eq('id', pairingId).maybeSingle(),
      readFallback(sb),
    ]);
    if (!pairing) return json({ error: 'Assigned pairing record not found.' }, 404);
    const pRow = pairing as Record<string, unknown>;
    const tid = String(pRow.tournament_id);
    const tables = await getTablesForTournament(sb, tid);
    const tbl = tables.find((t) => t.id === tableId);
    if (!tbl) return json({ error: 'Physical table not found.' }, 404);

    // Optional strict verification when official scans a player QR pass at the table
    if (b.scannedPlayerCode && (side === 'white' || side === 'black')) {
      const needle = String(b.scannedPlayerCode).trim().toUpperCase();
      const expectedRegId =
        side === 'white'
          ? String(pRow.white_registration_id ?? '').toUpperCase()
          : String(pRow.black_registration_id ?? '').toUpperCase();
      const expectedCkcId =
        side === 'white'
          ? String(pRow.white_ckc_id ?? '').toUpperCase()
          : String(pRow.black_ckc_id ?? '').toUpperCase();
      if (needle !== expectedRegId && (!expectedCkcId || needle !== expectedCkcId)) {
        return json(
          {
            error: `SEATING MISMATCH! Scanned player "${b.scannedPlayerCode}" is NOT assigned as ${side.toUpperCase()} at ${tbl.tableCode} (Board #${pRow.board_number}).`,
            mismatch: true,
          },
          409
        );
      }
    }

    const nowIso = new Date().toISOString();
    const { data: existingAssignDb, error: aQueryErr } = await sb
      .from('round_table_assignments')
      .select('*')
      .eq('pairing_id', pairingId)
      .maybeSingle();
    const curAssign =
      !aQueryErr && existingAssignDb
        ? {
            whitePresent: Boolean((existingAssignDb as Record<string, unknown>).white_present),
            blackPresent: Boolean((existingAssignDb as Record<string, unknown>).black_present),
          }
        : fb.assignments.find((a) => a.pairingId === pairingId) ?? {
            whitePresent: false,
            blackPresent: false,
          };

    const nextWhite = side === 'white' || side === 'both' ? true : curAssign.whitePresent;
    const nextBlack = side === 'black' || side === 'both' ? true : curAssign.blackPresent;
    const nextStatus: RoundTableAssignmentRecord['matchStatus'] =
      side === 'issue'
        ? 'issue_flagged'
        : nextWhite && nextBlack
          ? 'both_present'
          : nextWhite || nextBlack
            ? 'one_present'
            : 'awaiting_players';

    await sb
      .from('round_table_assignments')
      .update({
        white_present: nextWhite,
        black_present: nextBlack,
        match_status: nextStatus,
        updated_at: nowIso,
      })
      .eq('pairing_id', pairingId)
      .then(() => undefined, () => undefined);

    const fbAssign = fb.assignments.find((a) => a.pairingId === pairingId);
    if (fbAssign) {
      fbAssign.whitePresent = nextWhite;
      fbAssign.blackPresent = nextBlack;
      fbAssign.matchStatus = nextStatus;
      fbAssign.updatedAt = nowIso;
    }

    // Mark player registration attendance present if verified
    if (nextWhite && pRow.white_registration_id) {
      await sb
        .from('tournament_registrations')
        .update({ attendance_status: 'present' })
        .eq('id', String(pRow.white_registration_id))
        .then(() => undefined, () => undefined);
    }
    if (nextBlack && pRow.black_registration_id) {
      await sb
        .from('tournament_registrations')
        .update({ attendance_status: 'present' })
        .eq('id', String(pRow.black_registration_id))
        .then(() => undefined, () => undefined);
    }

    const verif: SeatingVerificationRecord = {
      id: `svf_${crypto.randomUUID().slice(0, 10)}`,
      tournamentId: tid,
      roundId,
      pairingId,
      tableId,
      tableCode: tbl.tableCode,
      sideVerified: side,
      playerRegistrationId:
        side === 'white'
          ? (pRow.white_registration_id ? String(pRow.white_registration_id) : null)
          : side === 'black'
            ? (pRow.black_registration_id ? String(pRow.black_registration_id) : null)
            : null,
      verifiedBy: auth.sub,
      verifiedByEmail: auth.email,
      issueReason: b.issueReason ? String(b.issueReason) : null,
      notes: b.notes ? String(b.notes) : null,
      createdAt: nowIso,
    };

    const { error: svErr } = await sb.from('seating_verifications').insert({
      id: verif.id,
      tournament_id: tid,
      round_id: roundId,
      pairing_id: pairingId,
      table_id: tableId,
      table_code: tbl.tableCode,
      side_verified: side,
      player_registration_id: verif.playerRegistrationId,
      verified_by: auth.sub,
      verified_by_email: auth.email,
      issue_reason: verif.issueReason,
      notes: verif.notes,
      created_at: nowIso,
    });
    if (svErr && isMissingRelation(svErr)) {
      fb.verifications.unshift(verif);
    }
    await writeFallback(sb, fb).catch(() => undefined);

    if (side === 'issue' && b.issueReason) {
      await sb.from('tournament_incidents').insert({
        id: `inc_${crypto.randomUUID().slice(0, 10)}`,
        tournament_id: tid,
        category_key: String(pRow.category_key ?? 'open'),
        round_number: Number(pRow.round_number ?? 1),
        board_number: Number(pRow.board_number ?? 1),
        incident_type: 'seating_issue',
        description: `[${tbl.tableCode}] ${String(b.issueReason)}${b.notes ? ` — ${b.notes}` : ''}`,
        status: 'open',
        reported_by: auth.sub,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }

    return json({
      ok: true,
      verification: verif,
      whitePresent: nextWhite,
      blackPresent: nextBlack,
      matchStatus: nextStatus,
    });
  }

  // 11. TABLE-BOUND MATCH RESULT SUBMISSION (Bound strictly to Table + Round + Pairing ID)
  if (path === '/api/staff/table-qr/submit-result' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      tableId?: string;
      pairingId?: string;
      roundId?: string;
      result?: PairingResult;
      reason?: string;
      notes?: string;
    };
    const tableId = String(b.tableId ?? '').trim();
    const pairingId = String(b.pairingId ?? '').trim();
    const roundId = String(b.roundId ?? '').trim();
    const nextResult = String(b.result ?? '').trim() as PairingResult;

    if (!tableId || !pairingId || !roundId || !['1-0', '0-1', '0.5-0.5', '1-0F', '0-1F'].includes(nextResult)) {
      return json({ error: 'Valid tableId, roundId, pairingId, and result (1-0, 0-1, 0.5-0.5, 1-0F, 0-1F) are required.' }, 400);
    }

    const [{ data: pairing }, assigns] = await Promise.all([
      sb.from('tournament_pairings').select('*').eq('id', pairingId).eq('round_id', roundId).maybeSingle(),
      sb.from('round_table_assignments').select('*').eq('pairing_id', pairingId).maybeSingle(),
    ]);
    if (!pairing) return json({ error: 'Pairing does not belong to this active round.' }, 404);

    const pRow = pairing as Record<string, unknown>;
    const tid = String(pRow.tournament_id);
    const fb = await readFallback(sb);
    const fbAssign = fb.assignments.find((a) => a.pairingId === pairingId);
    const boundTableId =
      (assigns.data as { table_id?: string } | null)?.table_id ??
      fbAssign?.tableId ??
      (pRow.table_id ? String(pRow.table_id) : '');
    if (boundTableId && boundTableId !== tableId) {
      return json({ error: 'Table mismatch: this pairing is assigned to a different physical table.' }, 409);
    }

    const prevResult = String(pRow.result ?? 'pending');
    if (prevResult !== 'pending' && prevResult !== nextResult && (!b.reason || b.reason.trim().length < 3)) {
      return json(
        { error: `Board already recorded "${prevResult}". Arbiter reason is required to override score.` },
        409
      );
    }

    const pts = resultToPoints(nextResult);
    const nowIso = new Date().toISOString();
    const { data: updated, error } = await sb
      .from('tournament_pairings')
      .update({
        result: nextResult,
        white_points: pts.white,
        black_points: pts.black,
        notes: b.notes ? String(b.notes) : pRow.notes,
        updated_at: nowIso,
      })
      .eq('id', pairingId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    await sb
      .from('round_table_assignments')
      .update({ match_status: 'result_recorded', updated_at: nowIso })
      .eq('pairing_id', pairingId)
      .then(() => undefined, () => undefined);
    if (fbAssign) {
      fbAssign.matchStatus = 'result_recorded';
      fbAssign.updatedAt = nowIso;
    }

    if (prevResult !== 'pending' && prevResult !== nextResult) {
      const logRec: ResultCorrectionLogRecord = {
        id: `corr_${crypto.randomUUID().slice(0, 10)}`,
        tournamentId: tid,
        roundId,
        pairingId,
        previousResult: prevResult,
        newResult: nextResult,
        reason: String(b.reason ?? 'Table QR correction'),
        changedBy: auth.sub,
        changedByEmail: auth.email,
        createdAt: nowIso,
      };
      const { error: corrErr } = await sb.from('result_correction_logs').insert({
        id: logRec.id,
        tournament_id: tid,
        round_id: roundId,
        pairing_id: pairingId,
        previous_result: prevResult,
        new_result: nextResult,
        reason: logRec.reason,
        changed_by: auth.sub,
        changed_by_email: auth.email,
        created_at: nowIso,
      });
      if (corrErr && isMissingRelation(corrErr)) {
        fb.corrections.unshift(logRec);
      }
    }

    const verif: SeatingVerificationRecord = {
      id: `svf_${crypto.randomUUID().slice(0, 10)}`,
      tournamentId: tid,
      roundId,
      pairingId,
      tableId,
      tableCode: fbAssign?.tableCode ?? tableId,
      sideVerified: 'result',
      verifiedBy: auth.sub,
      verifiedByEmail: auth.email,
      notes: `Submitted result ${nextResult}`,
      createdAt: nowIso,
    };
    const { error: svErr } = await sb.from('seating_verifications').insert({
      id: verif.id,
      tournament_id: tid,
      round_id: roundId,
      pairing_id: pairingId,
      table_id: tableId,
      table_code: verif.tableCode,
      side_verified: 'result',
      verified_by: auth.sub,
      verified_by_email: auth.email,
      notes: verif.notes,
      created_at: nowIso,
    });
    if (svErr && isMissingRelation(svErr)) {
      fb.verifications.unshift(verif);
    }
    await writeFallback(sb, fb).catch(() => undefined);

    // Check if round completed
    const { data: siblings } = await sb.from('tournament_pairings').select('result').eq('round_id', roundId);
    const anyPending = ((siblings ?? []) as Array<Record<string, unknown>>).some((s) => s.result === 'pending');
    await sb
      .from('tournament_rounds')
      .update({
        status: anyPending ? 'in_progress' : 'completed',
        completed_at: anyPending ? null : nowIso,
      })
      .eq('id', roundId)
      .then(() => undefined, () => undefined);

    await writeArbiterAudit(sb, auth, 'table_qr.result_submitted', 'tournament_pairing', pairingId, `Result ${nextResult} recorded via Table ${verif.tableCode} (Round ${pRow.round_number})`);
    return json({ ok: true, pairing: updated });
  }

  return null;
}
