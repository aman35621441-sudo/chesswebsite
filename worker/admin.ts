import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SITE_CMS_CONFIG } from '../src/data/cmsDefaults';
import { sendZohoSmtpWorker, type WorkerSmtpConfig } from './smtp';

export interface WorkerAuthUser {
  sub: string;
  email: string;
  role: string;
  panelPermissions?: string[];
  ckcPlayerId?: string;
}

export interface AdminContext {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  smtp: WorkerSmtpConfig;
  auth: WorkerAuthUser;
  hashPassword: (pw: string) => string;
  verifyPassword: (pw: string, hash: string) => boolean;
  sanitizeUser: (row: Record<string, unknown>) => Record<string, unknown>;
  allocateCkcId: (sb: SupabaseClient, year?: number) => Promise<string>;
}

const ALL_PERMISSIONS = [
  'players',
  'tournaments',
  'registrations',
  'finance',
  'inquiries',
  'academy',
  'announcements',
  'cms',
  'certificates',
  'reports',
  'settings',
  'audit_logs',
  'team',
];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseJsonArray<T = string>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function hasPanelAccess(auth: WorkerAuthUser, requiredPerm?: string): boolean {
  if (auth.role === 'admin') return true;
  const perms = auth.panelPermissions ?? [];
  if (!requiredPerm) return auth.role !== 'player' || perms.length > 0;
  return perms.includes(requiredPerm);
}

async function writeAudit(
  sb: SupabaseClient,
  auth: WorkerAuthUser,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string
) {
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

export async function handleAdminApi(ctx: AdminContext): Promise<Response> {
  const { request, path, method, url, sb, smtp, auth } = ctx;

  if (!hasPanelAccess(auth)) {
    return json({ error: 'Admin or staff panel permission required.' }, 403);
  }

  // 1. OVERVIEW
  if (path === '/api/admin/overview' && method === 'GET') {
    const [usersRes, regsRes, toursRes, expRes, incRes, inqRes, waitRes, logsRes] =
      await Promise.all([
        sb.from('users').select('*').order('created_at', { ascending: false }),
        sb.from('tournament_registrations').select('*').order('created_at', { ascending: false }),
        sb.from('tournaments').select('*').eq('is_archived', false),
        sb.from('expenses').select('*'),
        sb.from('finance_income').select('*'),
        sb.from('inquiries').select('*').order('created_at', { ascending: false }),
        sb.from('academy_waitlist').select('*').order('created_at', { ascending: false }),
        sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(20),
      ]);

    const users = (usersRes.data ?? []) as Array<Record<string, unknown>>;
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    const tours = (toursRes.data ?? []) as Array<Record<string, unknown>>;
    const expenses = (expRes.data ?? []) as Array<Record<string, unknown>>;
    const incomes = (incRes.data ?? []) as Array<Record<string, unknown>>;
    const inquiries = (inqRes.data ?? []) as Array<Record<string, unknown>>;
    const waitlist = (waitRes.data ?? []) as Array<Record<string, unknown>>;
    const logs = (logsRes.data ?? []) as Array<Record<string, unknown>>;

    const playersOnly = users.filter((u) => u.role === 'player');
    const confirmed = regs.filter((r) => r.payment_status === 'paid_verified');
    const pending = regs.filter((r) => r.payment_status === 'pending_payment');
    const verifiedRegInr = confirmed.reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const otherIncomeInr = incomes.reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const verifiedRevenueInr = verifiedRegInr + otherIncomeInr;
    const pendingRevenueInr = pending.reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const totalExpensesInr = expenses.reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);

    // Category breakdown
    const catMap = new Map<string, { categoryId: string; categoryName: string; count: number; verifiedInr: number; pendingInr: number }>();
    for (const r of regs) {
      const cid = String(r.category_id ?? 'open');
      const cur = catMap.get(cid) ?? {
        categoryId: cid,
        categoryName: String(r.category_name ?? cid),
        count: 0,
        verifiedInr: 0,
        pendingInr: 0,
      };
      cur.count += 1;
      if (r.payment_status === 'paid_verified') cur.verifiedInr += Number(r.entry_fee_inr ?? 0);
      if (r.payment_status === 'pending_payment') cur.pendingInr += Number(r.entry_fee_inr ?? 0);
      catMap.set(cid, cur);
    }

    return json({
      viewerRole: auth.role,
      viewerPermissions: auth.role === 'admin' ? ALL_PERMISSIONS : (auth.panelPermissions ?? []),
      storageEngine: 'supabase_postgres',
      metrics: {
        totalRegisteredPlayers: playersOnly.length,
        totalWebsiteUsers: users.length,
        totalTournamentRegistrations: regs.length,
        confirmedRegistrations: confirmed.length,
        pendingRegistrations: pending.length,
        pendingRevenueInr,
        verifiedRevenueInr,
        totalExpensesInr,
        netBalanceInr: verifiedRevenueInr - totalExpensesInr,
        upcomingTournamentsCount: tours.filter((t) =>
          ['upcoming', 'registration_open', 'ongoing'].includes(String(t.status))
        ).length,
        activeCoursesCount: 1,
        totalInquiries: inquiries.length,
        totalWaitlist: waitlist.length,
        totalPlayers: playersOnly.length,
        totalRegistrations: regs.length,
      },
      recentRegistrations: regs.slice(0, 10),
      recentInquiries: inquiries.slice(0, 10),
      recentlyRegisteredPlayers: playersOnly.slice(0, 8).map(ctx.sanitizeUser),
      recentTransactions: regs.slice(0, 10).map((r) => ({
        id: r.id,
        orderId: r.order_id,
        playerName: r.player_name,
        ckcPlayerId: r.ckc_player_id,
        tournamentId: r.tournament_id,
        categoryName: r.category_name,
        amountInr: Number(r.entry_fee_inr ?? 0),
        provider: r.preferred_gateway ?? 'razorpay',
        paymentStatus: r.payment_status,
        refundStatus: 'none',
        createdAt: r.created_at,
      })),
      recentAdminActivity: logs,
      registrationChart: [],
      categoryBreakdown: Array.from(catMap.values()),
    });
  }

  // 2. PLAYERS
  if (path === '/api/admin/players' && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const { data } = await sb.from('users').select('*').order('created_at', { ascending: false });
    return json({ players: (data ?? []).map((u) => ctx.sanitizeUser(u as Record<string, unknown>)) });
  }

  if (path === '/api/admin/players' && method === 'POST') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const firstName = String(b.firstName ?? '').trim();
    const lastName = String(b.lastName ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    if (firstName.length < 2 || !lastName || !email || password.length < 8) {
      return json({ error: 'First name, last name, valid email, and 8+ char password are required.' }, 400);
    }
    const { data: ex } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (ex) return json({ error: 'Email already exists.' }, 409);

    const ckcPlayerId = await ctx.allocateCkcId(sb, 2026);
    const nowIso = new Date().toISOString();
    const row = {
      id: `usr_${crypto.randomUUID()}`,
      username: null,
      full_name: `${firstName} ${lastName}`.trim(),
      first_name: firstName,
      last_name: lastName,
      father_name: b.fatherName ? String(b.fatherName).trim() : null,
      mother_name: b.motherName ? String(b.motherName).trim() : null,
      date_of_birth: b.dateOfBirth ? String(b.dateOfBirth).trim() : null,
      district: b.district ? String(b.district).trim() : null,
      state: b.state ? String(b.state).trim() : null,
      address: b.address ? String(b.address).trim() : null,
      photo_path: b.playerPhotoDataUrl ? 'uploaded_by_admin' : null,
      agreed_to_club_terms: true,
      agreed_at: nowIso,
      email,
      password_hash: ctx.hashPassword(password),
      phone: b.phone ? String(b.phone).trim() : null,
      city: b.district && b.state ? `${b.district}, ${b.state}` : null,
      role: 'player',
      panel_permissions: [],
      is_active: true,
      ckc_player_id: ckcPlayerId,
      created_at: nowIso,
    };
    const { error } = await sb.from('users').insert(row);
    if (error) return json({ error: error.message }, 400);

    await sendZohoSmtpWorker(smtp, {
      to: email,
      subject: `Welcome to Chess Knight Club — Your CKC Player ID: ${ckcPlayerId}`,
      text: `Dear ${row.full_name},\n\nAn administrator has created your Chess Knight Club profile.\nYour Permanent CKC Player ID: ${ckcPlayerId}\n\nhttps://chessknightclub.in`,
    }).catch(() => undefined);

    await writeAudit(sb, auth, 'player.create', 'user', row.id, `Added player ${row.full_name} (${ckcPlayerId}).`);
    return json({ player: ctx.sanitizeUser(row) }, 201);
  }

  if (path.startsWith('/api/admin/players/') && path.endsWith('/history') && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/players/', '').replace('/history', ''));
    const { data: player } = await sb.from('users').select('*').eq('id', id).maybeSingle();
    if (!player) return json({ error: 'Player not found.' }, 404);
    const email = String((player as Record<string, unknown>).email);
    const [regs, wait] = await Promise.all([
      sb.from('tournament_registrations').select('*').or(`user_id.eq.${id},email.eq.${email}`),
      sb.from('academy_waitlist').select('*').eq('email', email),
    ]);
    return json({
      player: ctx.sanitizeUser(player as Record<string, unknown>),
      registrations: regs.data ?? [],
      payments: (regs.data ?? []).map((r: Record<string, unknown>) => ({
        id: r.id,
        orderId: r.order_id,
        amountInr: Number(r.entry_fee_inr ?? 0),
        paymentStatus: r.payment_status,
        provider: r.preferred_gateway,
        createdAt: r.created_at,
      })),
      academyWaitlist: wait.data ?? [],
    });
  }

  if (path.startsWith('/api/admin/players/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/players/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.fullName !== undefined) updates.full_name = String(b.fullName).trim();
    if (b.phone !== undefined) updates.phone = b.phone ? String(b.phone).trim() : null;
    if (b.district !== undefined) updates.district = b.district ? String(b.district).trim() : null;
    if (b.state !== undefined) updates.state = b.state ? String(b.state).trim() : null;
    if (b.address !== undefined) updates.address = b.address ? String(b.address).trim() : null;
    if (b.isActive !== undefined) updates.is_active = Boolean(b.isActive);
    if (b.playerIdStatus !== undefined) updates.player_id_status = String(b.playerIdStatus);
    if (b.adminNotes !== undefined) updates.admin_notes = String(b.adminNotes);
    const { data: updated, error } = await sb.from('users').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ player: ctx.sanitizeUser(updated as Record<string, unknown>) });
  }

  // 3. TOURNAMENTS & CATEGORIES
  if (path === '/api/admin/tournaments' && method === 'GET') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const [tRes, cRes] = await Promise.all([
      sb.from('tournaments').select('*').order('start_date_iso', { ascending: true }),
      sb.from('tournament_categories').select('*').order('sort_order', { ascending: true }),
    ]);
    const cats = (cRes.data ?? []) as Array<Record<string, unknown>>;
    const tournaments = ((tRes.data ?? []) as Array<Record<string, unknown>>).map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title,
      seasonLabel: t.season_label,
      description: t.description,
      venue: t.venue,
      formatSummary: t.format_summary,
      timeControl: t.time_control,
      rounds: t.rounds,
      startDateLabel: t.start_date_label,
      startDateIso: t.start_date_iso,
      registrationOpensAt: t.registration_opens_at,
      registrationClosesAt: t.registration_closes_at,
      capacity: t.capacity,
      prizePoolInr: Number(t.prize_pool_inr ?? 0),
      prizeSummaryNote: t.prize_summary_note,
      rulesText: t.rules_text,
      organizer: t.organizer,
      contactEmail: t.contact_email,
      contactPhone: t.contact_phone,
      status: t.status,
      isFeatured: Boolean(t.is_featured),
      isArchived: Boolean(t.is_archived),
      updatedAt: t.updated_at,
      categories: cats
        .filter((c) => c.tournament_id === t.id)
        .map((c) => ({
          id: c.id,
          tournamentId: c.tournament_id,
          categoryKey: c.category_key,
          name: c.name,
          dayLabel: c.day_label,
          eventDate: c.event_date,
          scheduleText: c.schedule_text,
          registrationDeadline: c.registration_deadline,
          entryFeeInr: Number(c.entry_fee_inr ?? 0),
          maxSeats: c.max_seats,
          minAge: c.min_age,
          maxAge: c.max_age,
          eligibilityNote: c.eligibility_note,
          categoryPrizePoolInr: Number(c.category_prize_pool_inr ?? 0),
          firstPrizeInr: Number(c.first_prize_inr ?? 0),
          secondPrizeInr: Number(c.second_prize_inr ?? 0),
          thirdPrizeInr: Number(c.third_prize_inr ?? 0),
          meritRecognition: c.merit_recognition,
          isEnabled: c.is_enabled !== false && c.is_enabled !== 0,
          registrationOpen: c.registration_open !== false && c.registration_open !== 0,
          sortOrder: Number(c.sort_order ?? 0),
        })),
    }));
    return json({ tournaments });
  }

  if (path.includes('/categories/') && path.startsWith('/api/admin/tournaments/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const catId = decodeURIComponent(path.split('/categories/')[1]);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.name !== undefined) updates.name = String(b.name);
    if (b.dayLabel !== undefined) updates.day_label = String(b.dayLabel);
    if (b.eventDate !== undefined) updates.event_date = b.eventDate;
    if (b.scheduleText !== undefined) updates.schedule_text = b.scheduleText;
    if (b.registrationDeadline !== undefined) updates.registration_deadline = b.registrationDeadline;
    if (b.entryFeeInr !== undefined) updates.entry_fee_inr = Number(b.entryFeeInr);
    if (b.maxSeats !== undefined) updates.max_seats = b.maxSeats;
    if (b.minAge !== undefined) updates.min_age = b.minAge;
    if (b.maxAge !== undefined) updates.max_age = b.maxAge;
    if (b.eligibilityNote !== undefined) updates.eligibility_note = b.eligibilityNote;
    if (b.firstPrizeInr !== undefined) updates.first_prize_inr = Number(b.firstPrizeInr);
    if (b.secondPrizeInr !== undefined) updates.second_prize_inr = Number(b.secondPrizeInr);
    if (b.thirdPrizeInr !== undefined) updates.third_prize_inr = Number(b.thirdPrizeInr);
    if (b.categoryPrizePoolInr !== undefined) updates.category_prize_pool_inr = Number(b.categoryPrizePoolInr);
    if (b.meritRecognition !== undefined) updates.merit_recognition = b.meritRecognition;
    if (b.isEnabled !== undefined) updates.is_enabled = Boolean(b.isEnabled);
    if (b.registrationOpen !== undefined) updates.registration_open = Boolean(b.registrationOpen);
    const { data, error } = await sb.from('tournament_categories').update(updates).eq('id', catId).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ category: data });
  }

  if (path.startsWith('/api/admin/tournaments/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.title !== undefined) updates.title = b.title;
    if (b.seasonLabel !== undefined) updates.season_label = b.seasonLabel;
    if (b.description !== undefined) updates.description = b.description;
    if (b.venue !== undefined) updates.venue = b.venue;
    if (b.formatSummary !== undefined) updates.format_summary = b.formatSummary;
    if (b.timeControl !== undefined) updates.time_control = b.timeControl;
    if (b.rounds !== undefined) updates.rounds = b.rounds;
    if (b.startDateLabel !== undefined) updates.start_date_label = b.startDateLabel;
    if (b.startDateIso !== undefined) updates.start_date_iso = b.startDateIso;
    if (b.prizePoolInr !== undefined) updates.prize_pool_inr = Number(b.prizePoolInr);
    if (b.prizeSummaryNote !== undefined) updates.prize_summary_note = b.prizeSummaryNote;
    if (b.rulesText !== undefined) updates.rules_text = b.rulesText;
    if (b.status !== undefined) updates.status = b.status;
    if (b.isFeatured !== undefined) updates.is_featured = Boolean(b.isFeatured);
    if (b.isArchived !== undefined) updates.is_archived = Boolean(b.isArchived);
    const { data, error } = await sb.from('tournaments').update(updates).eq('id', tid).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ tournament: data });
  }

  // 4. REGISTRATIONS
  if (path === '/api/admin/registrations' && method === 'GET') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const { data } = await sb.from('tournament_registrations').select('*').order('created_at', { ascending: false });
    return json({ registrations: data ?? [] });
  }

  if (path === '/api/admin/registrations' && method === 'POST') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(b.email ?? '').trim().toLowerCase();
    const { data: u } = await sb.from('users').select('id, ckc_player_id').eq('email', email).maybeSingle();
    const regId = `reg_${crypto.randomUUID()}`;
    const orderId = `ckc_manual_${Date.now()}`;
    const ckcId = b.ckcPlayerId ? String(b.ckcPlayerId).trim().toUpperCase() : ((u as { ckc_player_id?: string } | null)?.ckc_player_id ?? null);
    const { error } = await sb.from('tournament_registrations').insert({
      id: regId,
      user_id: (u as { id?: string } | null)?.id ?? null,
      ckc_player_id: ckcId,
      tournament_id: String(b.tournamentId ?? 'mind-masters-open-s2'),
      category_id: String(b.categoryId ?? 'open'),
      category_name: String(b.categoryName ?? b.categoryId ?? 'Open Category'),
      entry_fee_inr: Number(b.entryFeeInr ?? 400),
      player_name: String(b.playerName ?? '').trim(),
      email,
      phone: String(b.phone ?? '').trim(),
      city: String(b.city ?? 'India').trim(),
      preferred_gateway: 'razorpay',
      order_id: orderId,
      payment_status: String(b.paymentStatus ?? 'pending_payment'),
      verification_mode: 'admin_created',
      created_at: new Date().toISOString(),
    });
    if (error) return json({ error: error.message }, 400);
    await sendZohoSmtpWorker(smtp, {
      to: email,
      subject: `[Chess Knight Club] Tournament Registration Recorded`,
      text: `Dear ${b.playerName},\n\nYour tournament entry (${b.categoryId}) has been recorded.\nCKC Player ID: ${ckcId || 'Pending'}\nOrder Ref: ${orderId}\n\nhttps://chessknightclub.in`,
    }).catch(() => undefined);
    return json({ ok: true, id: regId }, 201);
  }

  if (path.startsWith('/api/admin/registrations/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const clean = path.replace('/api/admin/registrations/', '');
    const id = clean.split('/')[0];
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.paymentStatus !== undefined) updates.payment_status = b.paymentStatus;
    if (b.registrationStatus !== undefined) updates.registration_status = b.registrationStatus;
    if (b.attendanceStatus !== undefined) updates.attendance_status = b.attendanceStatus;
    if (b.adminNotes !== undefined) updates.admin_notes = b.adminNotes;
    const { error } = await sb.from('tournament_registrations').update(updates).eq('id', id);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  // 5. FINANCE
  if (path === '/api/admin/finance' && method === 'GET') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const [regsRes, expRes, incRes, refRes] = await Promise.all([
      sb.from('tournament_registrations').select('*').order('created_at', { ascending: false }),
      sb.from('expenses').select('*').order('expense_date', { ascending: false }),
      sb.from('finance_income').select('*').order('income_date', { ascending: false }),
      sb.from('refunds').select('*').order('created_at', { ascending: false }),
    ]);
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    const expenses = (expRes.data ?? []) as Array<Record<string, unknown>>;
    const incomes = (incRes.data ?? []) as Array<Record<string, unknown>>;
    const refunds = (refRes.data ?? []) as Array<Record<string, unknown>>;

    const tourRev = regs.filter((r) => r.payment_status === 'paid_verified').reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const pendingInr = regs.filter((r) => r.payment_status === 'pending_payment').reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const acadRev = incomes.filter((i) => i.source_type === 'academy').reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const sponRev = incomes.filter((i) => i.source_type === 'sponsorship').reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const otherRev = incomes.filter((i) => !['academy', 'sponsorship'].includes(String(i.source_type))).reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const totalIncome = tourRev + acadRev + sponRev + otherRev;
    const totalExp = expenses.reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);
    const paidExp = expenses.filter((e) => e.is_paid).reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);
    const refTotal = refunds.reduce((s, r) => s + Number(r.amount_inr ?? 0), 0);

    return json({
      summary: {
        totalIncomeInr: totalIncome,
        tournamentRevenueInr: tourRev,
        academyRevenueInr: acadRev,
        sponsorshipIncomeInr: sponRev,
        otherIncomeInr: otherRev,
        totalExpensesInr: totalExp,
        paidExpensesInr: paidExp,
        unpaidExpensesInr: totalExp - paidExp,
        pendingPaymentsInr: pendingInr,
        refundsTotalInr: refTotal,
        netFinancialPositionInr: totalIncome - totalExp - refTotal,
      },
      transactions: regs.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        playerName: r.player_name,
        ckcPlayerId: r.ckc_player_id,
        tournamentId: r.tournament_id,
        categoryName: r.category_name,
        amountInr: Number(r.entry_fee_inr ?? 0),
        provider: r.preferred_gateway ?? 'razorpay',
        paymentStatus: r.payment_status,
        refundStatus: 'none',
        createdAt: r.created_at,
      })),
      expenses,
      incomes,
      refunds,
      tournamentReports: [],
    });
  }

  // 6. INQUIRIES, WAITLIST, ANNOUNCEMENTS, RESULTS, TEAM, CMS, AUDIT, SETTINGS
  if (path === '/api/admin/inquiries' && method === 'GET') {
    const { data } = await sb.from('inquiries').select('*').order('created_at', { ascending: false });
    return json({ inquiries: data ?? [] });
  }
  if (path.startsWith('/api/admin/inquiries/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/inquiries/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    await sb.from('inquiries').update(b).eq('id', id);
    return json({ ok: true });
  }
  if (path.startsWith('/api/admin/inquiries/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/inquiries/', ''));
    await sb.from('inquiries').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/waitlist' && method === 'GET') {
    const { data } = await sb.from('academy_waitlist').select('*').order('created_at', { ascending: false });
    return json({ waitlist: data ?? [] });
  }
  if (path.startsWith('/api/admin/waitlist/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/waitlist/', ''));
    const b = (await request.json().catch(() => ({}))) as { status?: string };
    await sb.from('academy_waitlist').update({ status: b.status }).eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/announcements' && method === 'GET') {
    const { data } = await sb.from('announcements').select('*').order('created_at', { ascending: false });
    return json({
      announcements: ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
        id: a.id,
        category: a.category,
        title: a.title,
        dateLabel: a.date_label,
        statusTag: a.status_tag,
        summary: a.summary,
        details: parseJsonArray(a.details ?? a.details_json),
        isPublished: true,
      })),
    });
  }
  if (path === '/api/admin/announcements' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = `ann_${crypto.randomUUID()}`;
    const { error } = await sb.from('announcements').insert({
      id,
      category: b.category ?? 'Platform',
      title: String(b.title ?? ''),
      date_label: String(b.dateLabel ?? 'Notice'),
      status_tag: String(b.statusTag ?? 'Official'),
      summary: String(b.summary ?? ''),
      details: Array.isArray(b.details) ? b.details : [],
      created_at: new Date().toISOString(),
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, id }, 201);
  }
  if (path.startsWith('/api/admin/announcements/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/announcements/', ''));
    await sb.from('announcements').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/results' && method === 'GET') {
    const { data } = await sb.from('tournament_results').select('*').order('rank_position', { ascending: true });
    return json({ results: data ?? [] });
  }

  if (path === '/api/admin/team' && method === 'GET') {
    const { data } = await sb.from('users').select('*').neq('role', 'player').order('created_at', { ascending: false });
    return json({ members: (data ?? []).map((u) => ctx.sanitizeUser(u as Record<string, unknown>)) });
  }

  if (path === '/api/admin/audit-logs' && method === 'GET') {
    const limit = Number(url.searchParams.get('limit') ?? 100);
    const { data } = await sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    return json({ logs: data ?? [] });
  }

  if (path === '/api/admin/cms' && method === 'GET') {
    return json({
      draft: DEFAULT_SITE_CMS_CONFIG,
      published: DEFAULT_SITE_CMS_CONFIG,
      hasUnpublishedChanges: false,
    });
  }

  if (path === '/api/admin/email-center' && method === 'GET') {
    const [usersRes, regsRes, waitRes, campRes] = await Promise.all([
      sb.from('users').select('id, role'),
      sb.from('tournament_registrations').select('id, payment_status, category_id'),
      sb.from('academy_waitlist').select('id'),
      sb.from('email_campaigns').select('*').order('created_at', { ascending: false }).limit(25),
    ]);
    const players = (usersRes.data ?? []).filter((u: Record<string, unknown>) => u.role === 'player');
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    return json({
      smtpStatus: {
        configured: Boolean(smtp.user && smtp.pass),
        host: smtp.host,
        port: smtp.port,
        user: smtp.user,
      },
      recipientCounts: {
        all_players: players.length,
        confirmed_players: regs.filter((r) => r.payment_status === 'paid_verified').length,
        pending_players: regs.filter((r) => r.payment_status === 'pending_payment').length,
        category_u19: regs.filter((r) => r.category_id === 'u19').length,
        category_u15: regs.filter((r) => r.category_id === 'u15').length,
        category_u13: regs.filter((r) => r.category_id === 'u13').length,
        category_open: regs.filter((r) => r.category_id === 'open').length,
        waitlist: (waitRes.data ?? []).length,
      },
      templates: [
        { key: 'welcome', label: 'Welcome Email', subject: 'Welcome to Chess Knight Club', bodyText: 'Welcome to Chess Knight Club!' },
        { key: 'registration', label: 'Registration Confirmation', subject: 'Tournament Registration Confirmed', bodyText: 'Your tournament registration is confirmed.' },
        { key: 'payment', label: 'Payment Confirmation', subject: 'Payment Verified — Chess Knight Club', bodyText: 'Your entry fee payment is verified.' },
        { key: 'schedule_change', label: 'Schedule Update', subject: 'Tournament Schedule Update', bodyText: 'Important schedule update from Chess Knight Club.' },
        { key: 'winner_notice', label: 'Winner Announcement', subject: 'Congratulations — Chess Knight Club Results', bodyText: 'Congratulations on your tournament finish!' },
        { key: 'custom', label: 'Custom Announcement', subject: 'Chess Knight Club Update', bodyText: '' },
      ],
      campaigns: campRes.data ?? [],
    });
  }

  if (path === '/api/admin/email-center/send' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { singleRecipientEmail?: string; subject?: string; bodyText?: string };
    const to = String(b.singleRecipientEmail ?? '').trim();
    if (!to) return json({ error: 'Recipient email is required.' }, 400);
    const mail = await sendZohoSmtpWorker(smtp, {
      to,
      subject: String(b.subject ?? 'Chess Knight Club Notice'),
      text: String(b.bodyText ?? ''),
    });
    if (!mail.sent) return json({ error: mail.errorMessage || 'Failed to send email.' }, 502);
    return json({ ok: true, sentCount: 1, failedCount: 0, totalRecipients: 1 });
  }

  if (path === '/api/admin/settings' && method === 'GET') {
    return json({
      settings: {
        organizationName: 'Chess Knight Club',
        registrationCode: 'CKC-2026',
        allowPublicRegistrations: true,
        requireKycForTournament: false,
        maxRegistrationsPerEmail: 5,
        certificateSignatoryName: 'Aman Kumar',
        certificateSignatoryTitle: 'Founder, Chess Knight Club',
        maintenanceMode: false,
        maintenanceBannerText: '',
      },
      diagnostics: {
        storageEngine: 'supabase_postgres',
        hasExplicitJwtSecret: true,
        nodeEnv: 'production',
        smtpConfigured: Boolean(smtp.user && smtp.pass),
        smtpUser: smtp.user,
        gateways: { razorpay: false, cashfree: false, phonepe: false, payu: false },
      },
    });
  }

  return json({ error: `Admin endpoint ${method} ${path} is not yet implemented on Worker.` }, 404);
}
