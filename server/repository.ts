import { allocateNextCkcPlayerId, getDb } from './db.ts';
import { type PanelPermission, type UserRole } from './security.ts';
import { getSupabaseAdmin } from './services/supabaseClient.ts';
import { resolveTournamentImageUrl } from './services/tournamentMedia.ts';
import { DEFAULT_CLUB_SETTINGS, DEFAULT_SITE_CMS_CONFIG } from '../src/data/cmsDefaults.ts';
import type {
  ClubSettingsConfig,
  EmailCampaignRecord,
  SiteCmsConfig,
  TournamentResultRecord,
} from '../src/types/ckc.ts';

export interface UserRecord {
  id: string;
  username: string | null;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  father_name: string | null;
  mother_name: string | null;
  date_of_birth: string | null;
  aadhaar_masked: string | null;
  aadhaar_hash: string | null;
  district: string | null;
  state: string | null;
  address: string | null;
  photo_path: string | null;
  aadhaar_photo_path: string | null;
  agreed_to_club_terms: boolean | number;
  agreed_at: string | null;
  email: string;
  password_hash: string;
  phone: string | null;
  city: string | null;
  birth_year: number | null;
  role: UserRole;
  panel_permissions: PanelPermission[] | string;
  is_active: boolean | number;
  department?: string | null;
  designation?: string | null;
  admin_notes?: string | null;
  ckc_player_id: string;
  player_id_status: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_user_id: string | null;
  actor_username: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  previous_value: Record<string, unknown> | string | null;
  new_value: Record<string, unknown> | string | null;
  ip_address: string | null;
  created_at: string;
}

export interface RegistrationRecord {
  id: string;
  user_id: string | null;
  ckc_player_id: string | null;
  tournament_id: string;
  category_id: string;
  category_name: string;
  entry_fee_inr: number;
  player_name: string;
  email: string;
  phone: string;
  city: string;
  preferred_gateway: string;
  order_id: string | null;
  payment_id: string | null;
  payment_status: string;
  verification_mode: string;
  attendance_status?: string;
  is_waitlisted?: boolean | number;
  registration_status?: string;
  admin_notes?: string | null;
  created_at: string;
  verified_at: string | null;
}

export interface TournamentRecord {
  id: string;
  slug: string | null;
  title: string;
  season_label: string | null;
  description: string;
  organizer: string;
  contact_email: string | null;
  contact_phone: string | null;
  poster_path: string | null;
  gallery_paths: string[] | string;
  start_date_label: string;
  start_date_iso: string;
  registration_open_at: string | null;
  registration_close_at: string | null;
  venue: string;
  format_summary: string;
  time_control: string;
  rounds: string;
  rules_text: string | null;
  eligibility_text: string | null;
  capacity: number | null;
  default_fee_inr: number;
  prize_pool_inr: number;
  prize_summary_note: string | null;
  sponsors: Array<{ name: string; tier?: string; note?: string }> | string;
  status: string;
  is_published: boolean | number;
  is_featured: boolean | number;
  is_archived: boolean | number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentCategoryRecord {
  id: string;
  tournament_id: string;
  category_key: string;
  name: string;
  day_label: string;
  event_date: string | null;
  schedule_text: string | null;
  registration_deadline: string | null;
  entry_fee_inr: number;
  max_seats: number | null;
  min_age: number | null;
  max_age: number | null;
  eligibility_note: string;
  category_prize_pool_inr: number;
  first_prize_inr: number;
  second_prize_inr: number;
  third_prize_inr: number;
  merit_recognition: string;
  is_enabled: boolean | number;
  registration_open: boolean | number;
  sort_order: number;
  updated_at: string;
}

export interface InquiryRecord {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  category: string;
  target_mailbox: string;
  message: string;
  mail_status: string;
  mail_error: string | null;
  status?: string;
  admin_note?: string | null;
  created_at: string;
}

export interface WaitlistRecord {
  id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  program_id: string;
  notes: string | null;
  status: string;
  created_at: string;
}

export interface AnnouncementRecord {
  id: string;
  category: 'Tournaments' | 'Academy' | 'Platform';
  title: string;
  date_label: string;
  status_tag: string;
  summary: string;
  details: string[] | string;
  created_by: string | null;
  created_at: string;
}

export interface ExpenseRecord {
  id: string;
  tournament_id: string | null;
  category: string;
  amount_inr: number;
  expense_date: string;
  description: string;
  vendor: string | null;
  receipt_path: string | null;
  payment_method: string;
  payment_status: 'paid' | 'unpaid';
  is_archived: boolean | number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceIncomeRecord {
  id: string;
  tournament_id: string | null;
  source_type: 'sponsorship' | 'academy' | 'other';
  payer_name: string;
  amount_inr: number;
  income_date: string;
  reference_note: string | null;
  payment_method: string;
  status: 'received' | 'pending';
  created_by: string | null;
  created_at: string;
}

export interface RefundRecord {
  id: string;
  registration_id: string;
  ledger_id: string | null;
  tournament_id: string | null;
  amount_inr: number;
  reason: string;
  status: 'initiated' | 'processed';
  processed_by: string | null;
  created_at: string;
}

export function parsePermissions(raw: PanelPermission[] | string | null | undefined): PanelPermission[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PanelPermission[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function parseStringArray(raw: string[] | string | null | undefined): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export const ckcRepository = {
  getEngine(): 'supabase_postgres' | 'sqlite_local' {
    return getSupabaseAdmin() ? 'supabase_postgres' : 'sqlite_local';
  },

  async testConnection(): Promise<{ ok: boolean; engine: string; detail?: string }> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('users').select('id', { count: 'exact', head: true });
      if (error) {
        return {
          ok: false,
          engine: 'supabase_postgres',
          detail: error.message,
        };
      }
      return { ok: true, engine: 'supabase_postgres' };
    }
    getDb();
    return { ok: true, engine: 'sqlite_local' };
  },

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('*')
        .eq('email', email)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as unknown as UserRecord | undefined;
    return row ?? null;
  },

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const normalized = username.trim().toLowerCase();
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('*')
        .eq('username', normalized)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM users WHERE LOWER(username) = ?')
      .get(normalized) as unknown as UserRecord | undefined;
    return row ?? null;
  },

  async findUserByIdentifier(identifier: string): Promise<UserRecord | null> {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return null;
    if (clean.includes('@')) {
      const byEmail = await ckcRepository.findUserByEmail(clean);
      if (byEmail) return byEmail;
    }
    const byUsername = await ckcRepository.findUserByUsername(clean);
    if (byUsername) return byUsername;
    return ckcRepository.findUserByEmail(clean);
  },

  async findUserByAadhaarHash(aadhaarHash: string): Promise<UserRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('*')
        .eq('aadhaar_hash', aadhaarHash)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM users WHERE aadhaar_hash = ?')
      .get(aadhaarHash) as unknown as UserRecord | undefined;
    return row ?? null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as unknown as UserRecord | undefined;
    return row ?? null;
  },

  async findPublicPlayerByCkcId(ckcPlayerId: string): Promise<{
    full_name: string;
    city: string | null;
    district: string | null;
    state: string | null;
    player_id_status: string;
    created_at: string;
  } | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('full_name, city, district, state, player_id_status, created_at')
        .eq('ckc_player_id', ckcPlayerId)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return data ?? null;
    }

    const row = getDb()
      .prepare(
        'SELECT full_name, city, district, state, player_id_status, created_at FROM users WHERE ckc_player_id = ?'
      )
      .get(ckcPlayerId) as
      | {
          full_name: string;
          city: string | null;
          district: string | null;
          state: string | null;
          player_id_status: string;
          created_at: string;
        }
      | undefined;
    return row ?? null;
  },

  async allocateCkcPlayerId(year = 2026): Promise<string> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb.rpc('allocate_ckc_player_id', {
        p_year: year,
      });
      if (error || typeof data !== 'string') {
        throw new Error(
          `Failed to allocate CKC Player ID in Supabase: ${error?.message ?? 'unknown error'}`
        );
      }
      return data;
    }

    return allocateNextCkcPlayerId(getDb(), year);
  },

  async createUser(user: Omit<UserRecord, 'player_id_status'>): Promise<UserRecord> {
    const sb = getSupabaseAdmin();
    const permissions = parsePermissions(user.panel_permissions);

    if (sb) {
      const insertPayload = {
        ...user,
        panel_permissions: permissions,
        agreed_to_club_terms: Boolean(user.agreed_to_club_terms),
        is_active: user.is_active === undefined ? true : Boolean(user.is_active),
        department: user.department ?? null,
        designation: user.designation ?? null,
        player_id_status: 'verified',
      };
      const { data, error } = await sb
        .from('users')
        .insert(insertPayload)
        .select('*')
        .single();
      if (error) throw new Error(`Supabase insert user error: ${error.message}`);
      return data as UserRecord;
    }

    const record: UserRecord = {
      ...user,
      panel_permissions: JSON.stringify(permissions),
      agreed_to_club_terms: user.agreed_to_club_terms ? 1 : 0,
      is_active: user.is_active === undefined ? 1 : user.is_active ? 1 : 0,
      department: user.department ?? null,
      designation: user.designation ?? null,
      player_id_status: 'verified',
    };

    getDb()
      .prepare(
        `INSERT INTO users (
          id, username, full_name, first_name, last_name, father_name, mother_name,
          date_of_birth, aadhaar_masked, aadhaar_hash, district, state, address,
          photo_path, aadhaar_photo_path, agreed_to_club_terms, agreed_at,
          email, password_hash, phone, city, birth_year, role, panel_permissions,
          is_active, department, designation, ckc_player_id, player_id_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?)`
      )
      .run(
        record.id,
        record.username,
        record.full_name,
        record.first_name,
        record.last_name,
        record.father_name,
        record.mother_name,
        record.date_of_birth,
        record.aadhaar_masked,
        record.aadhaar_hash,
        record.district,
        record.state,
        record.address,
        record.photo_path,
        record.aadhaar_photo_path,
        record.agreed_to_club_terms ? 1 : 0,
        record.agreed_at,
        record.email,
        record.password_hash,
        record.phone,
        record.city,
        record.birth_year,
        record.role,
        String(record.panel_permissions),
        record.is_active ? 1 : 0,
        record.department ?? null,
        record.designation ?? null,
        record.ckc_player_id,
        record.created_at
      );

    return record;
  },

  async listAllUsers(): Promise<UserRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord[]) ?? [];
    }

    return getDb()
      .prepare('SELECT * FROM users ORDER BY created_at DESC')
      .all() as unknown as UserRecord[];
  },

  async updateUserByAdmin(
    userId: string,
    updates: Partial<{
      full_name: string;
      first_name: string | null;
      last_name: string | null;
      father_name: string | null;
      mother_name: string | null;
      date_of_birth: string | null;
      district: string | null;
      state: string | null;
      address: string | null;
      city: string | null;
      phone: string | null;
      role: UserRole;
      panel_permissions: PanelPermission[];
      is_active: boolean;
      department: string | null;
      designation: string | null;
      admin_notes: string | null;
      player_id_status: 'pending_verification' | 'verified';
      password_hash: string;
      username: string | null;
    }>
  ): Promise<UserRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('users')
        .update(updates)
        .eq('id', userId)
        .select('*')
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as UserRecord | null) ?? null;
    }

    const sets: string[] = [];
    const values: (string | number | null)[] = [];

    const push = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (updates.full_name !== undefined) push('full_name', updates.full_name);
    if (updates.first_name !== undefined) push('first_name', updates.first_name);
    if (updates.last_name !== undefined) push('last_name', updates.last_name);
    if (updates.father_name !== undefined) push('father_name', updates.father_name);
    if (updates.mother_name !== undefined) push('mother_name', updates.mother_name);
    if (updates.date_of_birth !== undefined) push('date_of_birth', updates.date_of_birth);
    if (updates.district !== undefined) push('district', updates.district);
    if (updates.state !== undefined) push('state', updates.state);
    if (updates.address !== undefined) push('address', updates.address);
    if (updates.city !== undefined) push('city', updates.city);
    if (updates.phone !== undefined) push('phone', updates.phone);
    if (updates.role !== undefined) push('role', updates.role);
    if (updates.panel_permissions !== undefined) {
      push('panel_permissions', JSON.stringify(updates.panel_permissions));
    }
    if (updates.is_active !== undefined) push('is_active', updates.is_active ? 1 : 0);
    if (updates.department !== undefined) push('department', updates.department);
    if (updates.designation !== undefined) push('designation', updates.designation);
    if (updates.admin_notes !== undefined) push('admin_notes', updates.admin_notes);
    if (updates.player_id_status !== undefined) {
      push('player_id_status', updates.player_id_status);
    }
    if (updates.password_hash !== undefined) {
      push('password_hash', updates.password_hash);
    }
    if (updates.username !== undefined) push('username', updates.username);

    if (sets.length === 0) {
      return ckcRepository.findUserById(userId);
    }

    values.push(userId);
    getDb()
      .prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);

    return ckcRepository.findUserById(userId);
  },

  async createRegistrationAndLedger(params: {
    registration: Omit<RegistrationRecord, 'payment_id' | 'verified_at'>;
    ledgerId: string;
  }): Promise<void> {
    const { registration, ledgerId } = params;
    const sb = getSupabaseAdmin();

    if (sb) {
      const { error: regErr } = await sb
        .from('tournament_registrations')
        .insert(registration);
      if (regErr) {
        throw new Error(`Supabase registration error: ${regErr.message}`);
      }

      const { error: ledErr } = await sb.from('finance_ledger').insert({
        id: ledgerId,
        registration_id: registration.id,
        gateway: registration.preferred_gateway,
        order_id: registration.order_id ?? '',
        amount_inr: registration.entry_fee_inr,
        status: registration.payment_status,
        verified_by_server: false,
        created_at: registration.created_at,
      });
      if (ledErr) {
        throw new Error(`Supabase ledger error: ${ledErr.message}`);
      }
      return;
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO tournament_registrations (
        id, user_id, ckc_player_id, tournament_id, category_id, category_name,
        entry_fee_inr, player_name, email, phone, city, preferred_gateway,
        order_id, payment_status, verification_mode, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      registration.id,
      registration.user_id,
      registration.ckc_player_id,
      registration.tournament_id,
      registration.category_id,
      registration.category_name,
      registration.entry_fee_inr,
      registration.player_name,
      registration.email,
      registration.phone,
      registration.city,
      registration.preferred_gateway,
      registration.order_id,
      registration.payment_status,
      registration.verification_mode,
      registration.created_at
    );

    db.prepare(
      `INSERT INTO finance_ledger (
        id, registration_id, gateway, order_id, amount_inr, status, verified_by_server, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      ledgerId,
      registration.id,
      registration.preferred_gateway,
      registration.order_id ?? '',
      registration.entry_fee_inr,
      registration.payment_status,
      registration.created_at
    );
  },

  async findRegistrationByIdAndOrder(
    id: string,
    orderId: string
  ): Promise<RegistrationRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_registrations')
        .select('*')
        .eq('id', id)
        .eq('order_id', orderId)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as RegistrationRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM tournament_registrations WHERE id = ? AND order_id = ?')
      .get(id, orderId) as unknown as RegistrationRecord | undefined;
    return row ?? null;
  },

  async listRegistrationsForUser(userId: string, email: string): Promise<RegistrationRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_registrations')
        .select('*')
        .or(`user_id.eq.${userId},email.eq.${email}`)
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as RegistrationRecord[]) ?? [];
    }

    return getDb()
      .prepare(
        `SELECT * FROM tournament_registrations
         WHERE user_id = ? OR email = ?
         ORDER BY created_at DESC`
      )
      .all(userId, email) as unknown as RegistrationRecord[];
  },

  async listAllRegistrations(): Promise<RegistrationRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_registrations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as RegistrationRecord[]) ?? [];
    }

    return getDb()
      .prepare('SELECT * FROM tournament_registrations ORDER BY created_at DESC')
      .all() as unknown as RegistrationRecord[];
  },

  async markRegistrationPaymentVerified(params: {
    registrationId: string;
    paymentId: string;
    verifiedAt: string;
  }): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error: regErr } = await sb
        .from('tournament_registrations')
        .update({
          payment_id: params.paymentId,
          payment_status: 'paid_verified',
          verification_mode: 'server_hmac_verified',
          verified_at: params.verifiedAt,
        })
        .eq('id', params.registrationId);
      if (regErr) throw new Error(`Supabase error: ${regErr.message}`);

      const { error: ledErr } = await sb
        .from('finance_ledger')
        .update({
          payment_id: params.paymentId,
          status: 'paid_verified',
          verified_by_server: true,
        })
        .eq('registration_id', params.registrationId);
      if (ledErr) throw new Error(`Supabase error: ${ledErr.message}`);
      return;
    }

    const db = getDb();
    db.prepare(
      `UPDATE tournament_registrations
       SET payment_id = ?, payment_status = 'paid_verified', verification_mode = 'server_hmac_verified', verified_at = ?
       WHERE id = ?`
    ).run(params.paymentId, params.verifiedAt, params.registrationId);

    db.prepare(
      `UPDATE finance_ledger
       SET payment_id = ?, status = 'paid_verified', verified_by_server = 1
       WHERE registration_id = ?`
    ).run(params.paymentId, params.registrationId);
  },

  async updateRegistrationStatusByAdmin(params: {
    registrationId: string;
    nextStatus: string;
    verifiedAt: string | null;
  }): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_registrations')
        .update({
          payment_status: params.nextStatus,
          verification_mode: 'admin_reconciled',
          verified_at: params.verifiedAt,
        })
        .eq('id', params.registrationId)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      if (!data || data.length === 0) return false;

      await sb
        .from('finance_ledger')
        .update({
          status: params.nextStatus,
          verified_by_server: params.nextStatus === 'paid_verified',
        })
        .eq('registration_id', params.registrationId);
      return true;
    }

    const db = getDb();
    const res = db
      .prepare(
        `UPDATE tournament_registrations
         SET payment_status = ?, verification_mode = 'admin_reconciled', verified_at = ?
         WHERE id = ?`
      )
      .run(params.nextStatus, params.verifiedAt, params.registrationId);
    if (res.changes === 0) return false;

    db.prepare(
      `UPDATE finance_ledger SET status = ?, verified_by_server = ? WHERE registration_id = ?`
    ).run(params.nextStatus, params.nextStatus === 'paid_verified' ? 1 : 0, params.registrationId);
    return true;
  },

  async updateRegistrationAttendance(params: {
    registrationId: string;
    attendanceStatus?: string;
    isWaitlisted?: boolean;
  }): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const updates: Record<string, unknown> = {};
      if (params.attendanceStatus !== undefined) {
        updates.attendance_status = params.attendanceStatus;
      }
      if (params.isWaitlisted !== undefined) {
        updates.is_waitlisted = params.isWaitlisted;
      }
      if (Object.keys(updates).length === 0) return true;
      const { data, error } = await sb
        .from('tournament_registrations')
        .update(updates)
        .eq('id', params.registrationId)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const sets: string[] = [];
    const values: (string | number)[] = [];
    if (params.attendanceStatus !== undefined) {
      sets.push('attendance_status = ?');
      values.push(params.attendanceStatus);
    }
    if (params.isWaitlisted !== undefined) {
      sets.push('is_waitlisted = ?');
      values.push(params.isWaitlisted ? 1 : 0);
    }
    if (sets.length === 0) return true;
    values.push(params.registrationId);
    const res = getDb()
      .prepare(`UPDATE tournament_registrations SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    return res.changes > 0;
  },

  async findRegistrationById(regId: string): Promise<RegistrationRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_registrations')
        .select('*')
        .eq('id', regId)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as RegistrationRecord | null) ?? null;
    }
    const row = getDb()
      .prepare('SELECT * FROM tournament_registrations WHERE id = ?')
      .get(regId) as unknown as RegistrationRecord | undefined;
    return row ?? null;
  },

  async updateRegistrationByAdmin(
    regId: string,
    updates: Partial<{
      player_name: string;
      email: string;
      phone: string;
      city: string;
      registration_status: string;
      attendance_status: string;
      is_waitlisted: boolean;
      admin_notes: string | null;
      payment_status: string;
      verified_at: string | null;
    }>
  ): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const dbUpdates: Record<string, unknown> = { ...updates };
      if (updates.payment_status !== undefined) {
        dbUpdates.verification_mode = 'admin_reconciled';
      }
      const { data, error } = await sb
        .from('tournament_registrations')
        .update(dbUpdates)
        .eq('id', regId)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      if (!data || data.length === 0) return false;

      if (updates.payment_status !== undefined) {
        await sb
          .from('finance_ledger')
          .update({
            status: updates.payment_status,
            verified_by_server: updates.payment_status === 'paid_verified',
          })
          .eq('registration_id', regId);
      }
      return true;
    }

    const sets: string[] = [];
    const values: (string | number | null)[] = [];
    const push = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (updates.player_name !== undefined) push('player_name', updates.player_name);
    if (updates.email !== undefined) push('email', updates.email);
    if (updates.phone !== undefined) push('phone', updates.phone);
    if (updates.city !== undefined) push('city', updates.city);
    if (updates.registration_status !== undefined) {
      push('registration_status', updates.registration_status);
    }
    if (updates.attendance_status !== undefined) {
      push('attendance_status', updates.attendance_status);
    }
    if (updates.is_waitlisted !== undefined) {
      push('is_waitlisted', updates.is_waitlisted ? 1 : 0);
    }
    if (updates.admin_notes !== undefined) push('admin_notes', updates.admin_notes);
    if (updates.payment_status !== undefined) {
      push('payment_status', updates.payment_status);
      push('verification_mode', 'admin_reconciled');
    }
    if (updates.verified_at !== undefined) push('verified_at', updates.verified_at);

    if (sets.length === 0) return true;
    values.push(regId);
    const db = getDb();
    const res = db
      .prepare(`UPDATE tournament_registrations SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    if (res.changes === 0) return false;

    if (updates.payment_status !== undefined) {
      db.prepare(
        `UPDATE finance_ledger SET status = ?, verified_by_server = ? WHERE registration_id = ?`
      ).run(
        updates.payment_status,
        updates.payment_status === 'paid_verified' ? 1 : 0,
        regId
      );
    }
    return true;
  },

  async getPlayerFullHistory(user: UserRecord) {
    const sb = getSupabaseAdmin();
    let allRegs: RegistrationRecord[];
    let allLedger: FinanceLedgerRow[];
    let allWaitlist: WaitlistRecord[];

    if (sb) {
      const [rRes, lRes, wRes] = await Promise.all([
        sb
          .from('tournament_registrations')
          .select('*')
          .order('created_at', { ascending: false }),
        sb
          .from('finance_ledger')
          .select('*')
          .order('created_at', { ascending: false }),
        sb
          .from('academy_waitlist')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);
      allRegs = (rRes.data ?? []) as RegistrationRecord[];
      allLedger = (lRes.data ?? []) as FinanceLedgerRow[];
      allWaitlist = (wRes.data ?? []) as WaitlistRecord[];
    } else {
      const db = getDb();
      allRegs = db
        .prepare('SELECT * FROM tournament_registrations ORDER BY created_at DESC')
        .all() as unknown as RegistrationRecord[];
      allLedger = db
        .prepare('SELECT * FROM finance_ledger ORDER BY created_at DESC')
        .all() as unknown as FinanceLedgerRow[];
      allWaitlist = db
        .prepare('SELECT * FROM academy_waitlist ORDER BY created_at DESC')
        .all() as unknown as WaitlistRecord[];
    }

    const emailLower = user.email.toLowerCase();
    const matchedRegs = allRegs.filter(
      (r) =>
        r.user_id === user.id ||
        (r.ckc_player_id && r.ckc_player_id === user.ckc_player_id) ||
        r.email.toLowerCase() === emailLower
    );
    const regById = new Map(matchedRegs.map((r) => [r.id, r]));
    const matchedTx = allLedger
      .filter((tx) => regById.has(tx.registration_id))
      .map((tx) => {
        const reg = regById.get(tx.registration_id)!;
        return {
          ...tx,
          player_name: reg.player_name,
          category_name: reg.category_name,
        };
      });
    const matchedWaitlist = allWaitlist.filter(
      (w) => w.user_id === user.id || w.email.toLowerCase() === emailLower
    );

    return {
      playerId: user.id,
      registrations: matchedRegs,
      transactions: matchedTx,
      waitlist: matchedWaitlist,
    };
  },

  async listTournaments(options?: {
    includeUnpublished?: boolean;
    includeArchived?: boolean;
  }) {
    const includeUnpublished = options?.includeUnpublished ?? false;
    const includeArchived = options?.includeArchived ?? false;
    const sb = getSupabaseAdmin();

    let tournaments: TournamentRecord[];
    let categories: TournamentCategoryRecord[];
    let registrations: RegistrationRecord[];

    if (sb) {
      const [tRes, cRes, rRes] = await Promise.all([
        sb
          .from('tournaments')
          .select('*')
          .order('is_featured', { ascending: false })
          .order('created_at', { ascending: true }),
        sb
          .from('tournament_categories')
          .select('*')
          .order('sort_order', { ascending: true }),
        sb.from('tournament_registrations').select('*'),
      ]);
      if (tRes.error) throw new Error(`Supabase error: ${tRes.error.message}`);
      if (cRes.error) throw new Error(`Supabase error: ${cRes.error.message}`);
      tournaments = (tRes.data ?? []) as TournamentRecord[];
      categories = (cRes.data ?? []) as TournamentCategoryRecord[];
      registrations = (rRes.data ?? []) as RegistrationRecord[];
    } else {
      const db = getDb();
      tournaments = db
        .prepare('SELECT * FROM tournaments ORDER BY is_featured DESC, created_at ASC')
        .all() as unknown as TournamentRecord[];
      categories = db
        .prepare('SELECT * FROM tournament_categories ORDER BY sort_order ASC')
        .all() as unknown as TournamentCategoryRecord[];
      registrations = db
        .prepare('SELECT * FROM tournament_registrations')
        .all() as unknown as RegistrationRecord[];
    }

    const filtered = tournaments.filter((t) => {
      if (!includeArchived && Boolean(t.is_archived)) return false;
      if (!includeUnpublished && !Boolean(t.is_published)) return false;
      return true;
    });

    return buildManagedTournaments(filtered, categories, registrations);
  },

  async findTournamentById(id: string) {
    const all = await ckcRepository.listTournaments({
      includeUnpublished: true,
      includeArchived: true,
    });
    return all.find((t) => t.id === id) ?? null;
  },

  async findTournamentCategory(tournamentId: string, categoryKey: string) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_categories')
        .select('*')
        .eq('tournament_id', tournamentId)
        .eq('category_key', categoryKey)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as TournamentCategoryRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM tournament_categories WHERE tournament_id = ? AND category_key = ?')
      .get(tournamentId, categoryKey) as unknown as TournamentCategoryRecord | undefined;
    return row ?? null;
  },

  async findTournamentCategoryById(categoryId: string) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_categories')
        .select('*')
        .eq('id', categoryId)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as TournamentCategoryRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM tournament_categories WHERE id = ?')
      .get(categoryId) as unknown as TournamentCategoryRecord | undefined;
    return row ?? null;
  },

  async createTournamentWithCategories(
    tournament: TournamentRecord,
    categories: TournamentCategoryRecord[]
  ): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error: tErr } = await sb.from('tournaments').insert({
        ...tournament,
        gallery_paths: Array.isArray(tournament.gallery_paths)
          ? tournament.gallery_paths
          : [],
        sponsors: Array.isArray(tournament.sponsors) ? tournament.sponsors : [],
        is_published: Boolean(tournament.is_published),
        is_featured: Boolean(tournament.is_featured),
        is_archived: Boolean(tournament.is_archived),
      });
      if (tErr) throw new Error(`Supabase error: ${tErr.message}`);

      if (categories.length > 0) {
        const { error: cErr } = await sb.from('tournament_categories').insert(
          categories.map((c) => ({
            ...c,
            is_enabled: Boolean(c.is_enabled),
            registration_open: Boolean(c.registration_open),
          }))
        );
        if (cErr) throw new Error(`Supabase category error: ${cErr.message}`);
      }
      return;
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO tournaments (
        id, slug, title, season_label, description, organizer, contact_email, contact_phone,
        poster_path, gallery_paths, start_date_label, start_date_iso,
        registration_open_at, registration_close_at, venue, format_summary, time_control, rounds,
        rules_text, eligibility_text, capacity, default_fee_inr, prize_pool_inr, prize_summary_note,
        sponsors, status, is_published, is_featured, is_archived, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      tournament.id,
      tournament.slug ?? null,
      tournament.title,
      tournament.season_label ?? null,
      tournament.description,
      tournament.organizer,
      tournament.contact_email ?? null,
      tournament.contact_phone ?? null,
      tournament.poster_path ?? null,
      JSON.stringify(
        Array.isArray(tournament.gallery_paths) ? tournament.gallery_paths : []
      ),
      tournament.start_date_label,
      tournament.start_date_iso,
      tournament.registration_open_at ?? null,
      tournament.registration_close_at ?? null,
      tournament.venue,
      tournament.format_summary,
      tournament.time_control,
      tournament.rounds,
      tournament.rules_text ?? null,
      tournament.eligibility_text ?? null,
      tournament.capacity ?? null,
      tournament.default_fee_inr,
      tournament.prize_pool_inr,
      tournament.prize_summary_note ?? null,
      JSON.stringify(Array.isArray(tournament.sponsors) ? tournament.sponsors : []),
      tournament.status,
      tournament.is_published ? 1 : 0,
      tournament.is_featured ? 1 : 0,
      tournament.is_archived ? 1 : 0,
      tournament.created_by ?? null,
      tournament.created_at,
      tournament.updated_at
    );

    const catStmt = db.prepare(
      `INSERT INTO tournament_categories (
        id, tournament_id, category_key, name, day_label, event_date, schedule_text,
        registration_deadline, entry_fee_inr, max_seats, min_age, max_age,
        eligibility_note, category_prize_pool_inr, first_prize_inr, second_prize_inr,
        third_prize_inr, merit_recognition, is_enabled, registration_open, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of categories) {
      catStmt.run(
        c.id,
        c.tournament_id,
        c.category_key,
        c.name,
        c.day_label,
        c.event_date ?? null,
        c.schedule_text ?? null,
        c.registration_deadline ?? null,
        c.entry_fee_inr,
        c.max_seats ?? null,
        c.min_age ?? null,
        c.max_age ?? null,
        c.eligibility_note,
        c.category_prize_pool_inr,
        c.first_prize_inr,
        c.second_prize_inr,
        c.third_prize_inr,
        c.merit_recognition,
        c.is_enabled ? 1 : 0,
        c.registration_open ? 1 : 0,
        c.sort_order,
        c.updated_at
      );
    }
  },

  async updateTournament(
    id: string,
    updates: Partial<TournamentRecord>
  ): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      if (updates.is_featured) {
        await sb.from('tournaments').update({ is_featured: false }).neq('id', id);
      }
      const { data, error } = await sb
        .from('tournaments')
        .update(updates)
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const db = getDb();
    if (updates.is_featured) {
      db.prepare('UPDATE tournaments SET is_featured = 0 WHERE id != ?').run(id);
    }

    const sets: string[] = [];
    const values: (string | number | null)[] = [];
    const push = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (updates.title !== undefined) push('title', updates.title);
    if (updates.season_label !== undefined) push('season_label', updates.season_label);
    if (updates.description !== undefined) push('description', updates.description);
    if (updates.organizer !== undefined) push('organizer', updates.organizer);
    if (updates.contact_email !== undefined) push('contact_email', updates.contact_email);
    if (updates.contact_phone !== undefined) push('contact_phone', updates.contact_phone);
    if (updates.poster_path !== undefined) push('poster_path', updates.poster_path);
    if (updates.gallery_paths !== undefined) {
      push('gallery_paths', JSON.stringify(updates.gallery_paths));
    }
    if (updates.start_date_label !== undefined) {
      push('start_date_label', updates.start_date_label);
    }
    if (updates.start_date_iso !== undefined) {
      push('start_date_iso', updates.start_date_iso);
    }
    if (updates.registration_open_at !== undefined) {
      push('registration_open_at', updates.registration_open_at);
    }
    if (updates.registration_close_at !== undefined) {
      push('registration_close_at', updates.registration_close_at);
    }
    if (updates.venue !== undefined) push('venue', updates.venue);
    if (updates.format_summary !== undefined) push('format_summary', updates.format_summary);
    if (updates.time_control !== undefined) push('time_control', updates.time_control);
    if (updates.rounds !== undefined) push('rounds', updates.rounds);
    if (updates.rules_text !== undefined) push('rules_text', updates.rules_text);
    if (updates.eligibility_text !== undefined) {
      push('eligibility_text', updates.eligibility_text);
    }
    if (updates.capacity !== undefined) push('capacity', updates.capacity);
    if (updates.default_fee_inr !== undefined) {
      push('default_fee_inr', updates.default_fee_inr);
    }
    if (updates.prize_pool_inr !== undefined) {
      push('prize_pool_inr', updates.prize_pool_inr);
    }
    if (updates.prize_summary_note !== undefined) {
      push('prize_summary_note', updates.prize_summary_note);
    }
    if (updates.sponsors !== undefined) {
      push('sponsors', JSON.stringify(updates.sponsors));
    }
    if (updates.status !== undefined) push('status', updates.status);
    if (updates.is_published !== undefined) {
      push('is_published', updates.is_published ? 1 : 0);
    }
    if (updates.is_featured !== undefined) {
      push('is_featured', updates.is_featured ? 1 : 0);
    }
    if (updates.is_archived !== undefined) {
      push('is_archived', updates.is_archived ? 1 : 0);
    }
    if (updates.updated_at !== undefined) push('updated_at', updates.updated_at);

    if (sets.length === 0) return true;
    values.push(id);
    const res = db
      .prepare(`UPDATE tournaments SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    return res.changes > 0;
  },

  async countRegistrationsForTournament(tournamentId: string): Promise<number> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { count, error } = await sb
        .from('tournament_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('tournament_id', tournamentId);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return count ?? 0;
    }

    const row = getDb()
      .prepare('SELECT COUNT(*) AS count FROM tournament_registrations WHERE tournament_id = ?')
      .get(tournamentId) as { count: number };
    return row.count;
  },

  async deleteTournament(id: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournaments')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const res = getDb().prepare('DELETE FROM tournaments WHERE id = ?').run(id);
    return res.changes > 0;
  },

  async createTournamentCategory(c: TournamentCategoryRecord): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('tournament_categories').insert({
        ...c,
        is_enabled: Boolean(c.is_enabled),
        registration_open: Boolean(c.registration_open),
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return;
    }

    getDb()
      .prepare(
        `INSERT INTO tournament_categories (
          id, tournament_id, category_key, name, day_label, event_date, schedule_text,
          registration_deadline, entry_fee_inr, max_seats, min_age, max_age,
          eligibility_note, category_prize_pool_inr, first_prize_inr, second_prize_inr,
          third_prize_inr, merit_recognition, is_enabled, registration_open, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        c.id,
        c.tournament_id,
        c.category_key,
        c.name,
        c.day_label,
        c.event_date,
        c.schedule_text,
        c.registration_deadline,
        c.entry_fee_inr,
        c.max_seats,
        c.min_age,
        c.max_age,
        c.eligibility_note,
        c.category_prize_pool_inr,
        c.first_prize_inr,
        c.second_prize_inr,
        c.third_prize_inr,
        c.merit_recognition,
        c.is_enabled ? 1 : 0,
        c.registration_open ? 1 : 0,
        c.sort_order,
        c.updated_at
      );
  },

  async updateTournamentCategory(
    categoryId: string,
    updates: Partial<TournamentCategoryRecord>
  ): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_categories')
        .update(updates)
        .eq('id', categoryId)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const sets: string[] = [];
    const values: (string | number | null)[] = [];
    const push = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (updates.name !== undefined) push('name', updates.name);
    if (updates.day_label !== undefined) push('day_label', updates.day_label);
    if (updates.event_date !== undefined) push('event_date', updates.event_date);
    if (updates.schedule_text !== undefined) push('schedule_text', updates.schedule_text);
    if (updates.registration_deadline !== undefined) {
      push('registration_deadline', updates.registration_deadline);
    }
    if (updates.entry_fee_inr !== undefined) push('entry_fee_inr', updates.entry_fee_inr);
    if (updates.max_seats !== undefined) push('max_seats', updates.max_seats);
    if (updates.min_age !== undefined) push('min_age', updates.min_age);
    if (updates.max_age !== undefined) push('max_age', updates.max_age);
    if (updates.eligibility_note !== undefined) {
      push('eligibility_note', updates.eligibility_note);
    }
    if (updates.category_prize_pool_inr !== undefined) {
      push('category_prize_pool_inr', updates.category_prize_pool_inr);
    }
    if (updates.first_prize_inr !== undefined) {
      push('first_prize_inr', updates.first_prize_inr);
    }
    if (updates.second_prize_inr !== undefined) {
      push('second_prize_inr', updates.second_prize_inr);
    }
    if (updates.third_prize_inr !== undefined) {
      push('third_prize_inr', updates.third_prize_inr);
    }
    if (updates.merit_recognition !== undefined) {
      push('merit_recognition', updates.merit_recognition);
    }
    if (updates.is_enabled !== undefined) {
      push('is_enabled', updates.is_enabled ? 1 : 0);
    }
    if (updates.registration_open !== undefined) {
      push('registration_open', updates.registration_open ? 1 : 0);
    }
    if (updates.updated_at !== undefined) push('updated_at', updates.updated_at);

    if (sets.length === 0) return true;
    values.push(categoryId);
    const res = getDb()
      .prepare(`UPDATE tournament_categories SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    return res.changes > 0;
  },

  async addAcademyWaitlist(entry: {
    id: string;
    user_id: string | null;
    full_name: string;
    email: string;
    phone: string | null;
    city: string | null;
    notes: string | null;
    created_at: string;
  }): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('academy_waitlist').insert({
        ...entry,
        program_id: 'ckc-beginner-4week',
        status: 'waitlisted',
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return;
    }

    getDb()
      .prepare(
        `INSERT INTO academy_waitlist (
          id, user_id, full_name, email, phone, city, program_id, notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ckc-beginner-4week', ?, 'waitlisted', ?)`
      )
      .run(
        entry.id,
        entry.user_id,
        entry.full_name,
        entry.email,
        entry.phone,
        entry.city,
        entry.notes,
        entry.created_at
      );
  },

  async listAllWaitlist(): Promise<WaitlistRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('academy_waitlist')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as WaitlistRecord[]) ?? [];
    }

    return getDb()
      .prepare('SELECT * FROM academy_waitlist ORDER BY created_at DESC')
      .all() as unknown as WaitlistRecord[];
  },

  async updateWaitlistStatus(id: string, status: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('academy_waitlist')
        .update({ status })
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const res = getDb()
      .prepare('UPDATE academy_waitlist SET status = ? WHERE id = ?')
      .run(status, id);
    return res.changes > 0;
  },

  async createInquiry(inquiry: InquiryRecord): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('inquiries').insert({
        ...inquiry,
        status: inquiry.status ?? 'new',
        admin_note: inquiry.admin_note ?? null,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return;
    }

    getDb()
      .prepare(
        `INSERT INTO inquiries (
          id, name, email, phone, organization, category, target_mailbox, message, mail_status, mail_error, status, admin_note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        inquiry.id,
        inquiry.name,
        inquiry.email,
        inquiry.phone,
        inquiry.organization,
        inquiry.category,
        inquiry.target_mailbox,
        inquiry.message,
        inquiry.mail_status,
        inquiry.mail_error,
        inquiry.status ?? 'new',
        inquiry.admin_note ?? null,
        inquiry.created_at
      );
  },

  async listAllInquiries(): Promise<InquiryRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('inquiries')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as InquiryRecord[]) ?? [];
    }

    return getDb()
      .prepare('SELECT * FROM inquiries ORDER BY created_at DESC')
      .all() as unknown as InquiryRecord[];
  },

  async updateInquiryByAdmin(
    id: string,
    updates: { status?: string; admin_note?: string | null }
  ): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('inquiries')
        .update(updates)
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const sets: string[] = [];
    const values: (string | null)[] = [];
    if (updates.status !== undefined) {
      sets.push('status = ?');
      values.push(updates.status);
    }
    if (updates.admin_note !== undefined) {
      sets.push('admin_note = ?');
      values.push(updates.admin_note);
    }
    if (sets.length === 0) return true;
    values.push(id);
    const res = getDb()
      .prepare(`UPDATE inquiries SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    return res.changes > 0;
  },

  async deleteInquiryByAdmin(id: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('inquiries')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const res = getDb().prepare('DELETE FROM inquiries WHERE id = ?').run(id);
    return res.changes > 0;
  },

  async listAnnouncements(): Promise<AnnouncementRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as AnnouncementRecord[]) ?? [];
    }

    return getDb()
      .prepare('SELECT * FROM announcements ORDER BY created_at DESC')
      .all() as unknown as AnnouncementRecord[];
  },

  async createAnnouncement(ann: AnnouncementRecord): Promise<AnnouncementRecord> {
    const sb = getSupabaseAdmin();
    const detailsArr = parseStringArray(ann.details);

    if (sb) {
      const { data, error } = await sb
        .from('announcements')
        .insert({ ...ann, details: detailsArr })
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return data as AnnouncementRecord;
    }

    getDb()
      .prepare(
        `INSERT INTO announcements (
          id, category, title, date_label, status_tag, summary, details, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ann.id,
        ann.category,
        ann.title,
        ann.date_label,
        ann.status_tag,
        ann.summary,
        JSON.stringify(detailsArr),
        ann.created_by,
        ann.created_at
      );

    return { ...ann, details: detailsArr };
  },

  async updateAnnouncement(
    id: string,
    updates: Partial<{
      category: 'Tournaments' | 'Academy' | 'Platform';
      title: string;
      date_label: string;
      status_tag: string;
      summary: string;
      details: string[];
    }>
  ): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('announcements')
        .update(updates)
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const sets: string[] = [];
    const values: string[] = [];
    if (updates.category !== undefined) {
      sets.push('category = ?');
      values.push(updates.category);
    }
    if (updates.title !== undefined) {
      sets.push('title = ?');
      values.push(updates.title);
    }
    if (updates.date_label !== undefined) {
      sets.push('date_label = ?');
      values.push(updates.date_label);
    }
    if (updates.status_tag !== undefined) {
      sets.push('status_tag = ?');
      values.push(updates.status_tag);
    }
    if (updates.summary !== undefined) {
      sets.push('summary = ?');
      values.push(updates.summary);
    }
    if (updates.details !== undefined) {
      sets.push('details = ?');
      values.push(JSON.stringify(updates.details));
    }
    if (sets.length === 0) return true;
    values.push(id);
    const res = getDb()
      .prepare(`UPDATE announcements SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values);
    return res.changes > 0;
  },

  async deleteAnnouncement(id: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('announcements')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return Boolean(data && data.length > 0);
    }

    const res = getDb().prepare('DELETE FROM announcements WHERE id = ?').run(id);
    return res.changes > 0;
  },

  async recordAuditLog(entry: AuditLogRecord): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('audit_logs').insert({
        ...entry,
        previous_value:
          typeof entry.previous_value === 'string'
            ? safeJsonParse(entry.previous_value)
            : entry.previous_value,
        new_value:
          typeof entry.new_value === 'string'
            ? safeJsonParse(entry.new_value)
            : entry.new_value,
      });
      if (error) {
        console.warn('[CKC AuditLog] Supabase insert warning:', error.message);
      }
      return;
    }

    getDb()
      .prepare(
        `INSERT INTO audit_logs (
          id, actor_user_id, actor_username, actor_name, actor_role,
          action, entity_type, entity_id, summary, previous_value, new_value,
          ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.actor_user_id,
        entry.actor_username,
        entry.actor_name,
        entry.actor_role,
        entry.action,
        entry.entity_type,
        entry.entity_id,
        entry.summary,
        entry.previous_value ? JSON.stringify(entry.previous_value) : null,
        entry.new_value ? JSON.stringify(entry.new_value) : null,
        entry.ip_address,
        entry.created_at
      );
  },

  async listAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
    const safeLimit = Math.max(1, Math.min(limit, 500));
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as AuditLogRecord[]) ?? [];
    }

    const rows = getDb()
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as unknown as AuditLogRecord[];

    return rows.map((row) => ({
      ...row,
      previous_value:
        typeof row.previous_value === 'string'
          ? safeJsonParse(row.previous_value)
          : row.previous_value,
      new_value:
        typeof row.new_value === 'string'
          ? safeJsonParse(row.new_value)
          : row.new_value,
    }));
  },

  async listAuditLogsByActor(actorUserId: string, limit = 80): Promise<AuditLogRecord[]> {
    const safeLimit = Math.max(1, Math.min(limit, 250));
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('audit_logs')
        .select('*')
        .eq('actor_user_id', actorUserId)
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as AuditLogRecord[]) ?? [];
    }

    const rows = getDb()
      .prepare('SELECT * FROM audit_logs WHERE actor_user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(actorUserId, safeLimit) as unknown as AuditLogRecord[];

    return rows.map((row) => ({
      ...row,
      previous_value:
        typeof row.previous_value === 'string'
          ? safeJsonParse(row.previous_value)
          : row.previous_value,
      new_value:
        typeof row.new_value === 'string'
          ? safeJsonParse(row.new_value)
          : row.new_value,
    }));
  },

  async findExpenseById(id: string): Promise<ExpenseRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('expenses')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as ExpenseRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM expenses WHERE id = ?')
      .get(id) as unknown as ExpenseRecord | undefined;
    return row ?? null;
  },

  async createExpense(expense: ExpenseRecord): Promise<ExpenseRecord> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('expenses')
        .insert({
          id: expense.id,
          tournament_id: expense.tournament_id,
          category: expense.category,
          amount_inr: expense.amount_inr,
          expense_date: expense.expense_date,
          description: expense.description,
          vendor: expense.vendor,
          receipt_path: expense.receipt_path,
          payment_method: expense.payment_method,
          payment_status: expense.payment_status,
          is_archived: Boolean(expense.is_archived),
          created_by: expense.created_by,
          created_at: expense.created_at,
          updated_at: expense.updated_at,
        })
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return data as ExpenseRecord;
    }

    getDb()
      .prepare(
        `INSERT INTO expenses (
          id, tournament_id, category, amount_inr, expense_date, description, vendor,
          receipt_path, payment_method, payment_status, is_archived, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        expense.id,
        expense.tournament_id ?? null,
        expense.category,
        expense.amount_inr,
        expense.expense_date,
        expense.description,
        expense.vendor ?? null,
        expense.receipt_path ?? null,
        expense.payment_method,
        expense.payment_status,
        expense.is_archived ? 1 : 0,
        expense.created_by ?? null,
        expense.created_at,
        expense.updated_at
      );
    return expense;
  },

  async updateExpense(
    id: string,
    updates: Partial<{
      tournament_id: string | null;
      category: string;
      amount_inr: number;
      expense_date: string;
      description: string;
      vendor: string | null;
      receipt_path: string | null;
      payment_method: string;
      payment_status: 'paid' | 'unpaid';
      is_archived: boolean;
      updated_at: string;
    }>
  ): Promise<ExpenseRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('expenses')
        .update(updates)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as ExpenseRecord | null) ?? null;
    }

    const db = getDb();
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (updates.tournament_id !== undefined) {
      sets.push('tournament_id = ?');
      vals.push(updates.tournament_id ?? null);
    }
    if (updates.category !== undefined) {
      sets.push('category = ?');
      vals.push(updates.category);
    }
    if (updates.amount_inr !== undefined) {
      sets.push('amount_inr = ?');
      vals.push(updates.amount_inr);
    }
    if (updates.expense_date !== undefined) {
      sets.push('expense_date = ?');
      vals.push(updates.expense_date);
    }
    if (updates.description !== undefined) {
      sets.push('description = ?');
      vals.push(updates.description);
    }
    if (updates.vendor !== undefined) {
      sets.push('vendor = ?');
      vals.push(updates.vendor ?? null);
    }
    if (updates.receipt_path !== undefined) {
      sets.push('receipt_path = ?');
      vals.push(updates.receipt_path ?? null);
    }
    if (updates.payment_method !== undefined) {
      sets.push('payment_method = ?');
      vals.push(updates.payment_method);
    }
    if (updates.payment_status !== undefined) {
      sets.push('payment_status = ?');
      vals.push(updates.payment_status);
    }
    if (updates.is_archived !== undefined) {
      sets.push('is_archived = ?');
      vals.push(updates.is_archived ? 1 : 0);
    }
    if (updates.updated_at !== undefined) {
      sets.push('updated_at = ?');
      vals.push(updates.updated_at);
    }
    if (sets.length > 0) {
      vals.push(id);
      db.prepare(`UPDATE expenses SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
    }
    return this.findExpenseById(id);
  },

  async deleteExpense(id: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error, count } = await sb
        .from('expenses')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (count ?? 0) > 0;
    }

    const res = getDb().prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return Number(res.changes ?? 0) > 0;
  },

  async createFinanceIncome(income: FinanceIncomeRecord): Promise<FinanceIncomeRecord> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('finance_income')
        .insert({
          id: income.id,
          tournament_id: income.tournament_id,
          source_type: income.source_type,
          payer_name: income.payer_name,
          amount_inr: income.amount_inr,
          income_date: income.income_date,
          reference_note: income.reference_note,
          payment_method: income.payment_method,
          status: income.status,
          created_by: income.created_by,
          created_at: income.created_at,
        })
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return data as FinanceIncomeRecord;
    }

    getDb()
      .prepare(
        `INSERT INTO finance_income (
          id, tournament_id, source_type, payer_name, amount_inr, income_date,
          reference_note, payment_method, status, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        income.id,
        income.tournament_id ?? null,
        income.source_type,
        income.payer_name,
        income.amount_inr,
        income.income_date,
        income.reference_note ?? null,
        income.payment_method,
        income.status,
        income.created_by ?? null,
        income.created_at
      );
    return income;
  },

  async createRefundAndSyncLedger(params: {
    refund: RefundRecord;
    registrationId: string;
    ledgerId?: string | null;
  }): Promise<RefundRecord> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('refunds')
        .insert({
          id: params.refund.id,
          registration_id: params.refund.registration_id,
          ledger_id: params.refund.ledger_id,
          tournament_id: params.refund.tournament_id,
          amount_inr: params.refund.amount_inr,
          reason: params.refund.reason,
          status: params.refund.status,
          processed_by: params.refund.processed_by,
          created_at: params.refund.created_at,
        })
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);

      const { error: regErr } = await sb
        .from('tournament_registrations')
        .update({ payment_status: 'refunded', registration_status: 'cancelled' })
        .eq('id', params.registrationId);
      if (regErr) throw new Error(`Supabase error: ${regErr.message}`);

      if (params.ledgerId) {
        await sb
          .from('finance_ledger')
          .update({ status: 'refunded' })
          .eq('id', params.ledgerId);
      } else {
        await sb
          .from('finance_ledger')
          .update({ status: 'refunded' })
          .eq('registration_id', params.registrationId);
      }
      return data as RefundRecord;
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO refunds (
        id, registration_id, ledger_id, tournament_id, amount_inr, reason, status, processed_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.refund.id,
      params.refund.registration_id,
      params.refund.ledger_id ?? null,
      params.refund.tournament_id ?? null,
      params.refund.amount_inr,
      params.refund.reason,
      params.refund.status,
      params.refund.processed_by ?? null,
      params.refund.created_at
    );

    db.prepare(
      `UPDATE tournament_registrations SET payment_status = 'refunded', registration_status = 'cancelled' WHERE id = ?`
    ).run(params.registrationId);

    if (params.ledgerId) {
      db.prepare(`UPDATE finance_ledger SET status = 'refunded' WHERE id = ?`).run(params.ledgerId);
    } else {
      db.prepare(`UPDATE finance_ledger SET status = 'refunded' WHERE registration_id = ?`).run(
        params.registrationId
      );
    }
    return params.refund;
  },

  async getFinanceOverview() {
    const sb = getSupabaseAdmin();
    let ledgerRows: FinanceLedgerRow[] = [];
    let registrations: RegistrationRecord[] = [];
    let expenses: ExpenseRecord[] = [];
    let incomes: FinanceIncomeRecord[] = [];
    let refunds: RefundRecord[] = [];
    let tournaments: TournamentRecord[] = [];
    let categories: TournamentCategoryRecord[] = [];

    if (sb) {
      const [ledRes, regRes, expRes, incRes, refRes, trnRes, catRes] = await Promise.all([
        sb.from('finance_ledger').select('*').order('created_at', { ascending: false }),
        sb.from('tournament_registrations').select('*').order('created_at', { ascending: false }),
        sb.from('expenses').select('*').order('expense_date', { ascending: false }),
        sb.from('finance_income').select('*').order('income_date', { ascending: false }),
        sb.from('refunds').select('*').order('created_at', { ascending: false }),
        sb.from('tournaments').select('*').order('is_featured', { ascending: false }),
        sb.from('tournament_categories').select('*').order('sort_order', { ascending: true }),
      ]);
      if (ledRes.error) throw new Error(`Supabase error: ${ledRes.error.message}`);
      if (regRes.error) throw new Error(`Supabase error: ${regRes.error.message}`);
      if (expRes.error) throw new Error(`Supabase error: ${expRes.error.message}`);
      if (incRes.error) throw new Error(`Supabase error: ${incRes.error.message}`);
      if (refRes.error) throw new Error(`Supabase error: ${refRes.error.message}`);
      if (trnRes.error) throw new Error(`Supabase error: ${trnRes.error.message}`);
      if (catRes.error) throw new Error(`Supabase error: ${catRes.error.message}`);

      ledgerRows = (ledRes.data ?? []) as FinanceLedgerRow[];
      registrations = (regRes.data ?? []) as RegistrationRecord[];
      expenses = (expRes.data ?? []) as ExpenseRecord[];
      incomes = (incRes.data ?? []) as FinanceIncomeRecord[];
      refunds = (refRes.data ?? []) as RefundRecord[];
      tournaments = (trnRes.data ?? []) as TournamentRecord[];
      categories = (catRes.data ?? []) as TournamentCategoryRecord[];
    } else {
      const db = getDb();
      ledgerRows = db
        .prepare('SELECT * FROM finance_ledger ORDER BY created_at DESC')
        .all() as unknown as FinanceLedgerRow[];
      registrations = db
        .prepare('SELECT * FROM tournament_registrations ORDER BY created_at DESC')
        .all() as unknown as RegistrationRecord[];
      expenses = db
        .prepare('SELECT * FROM expenses ORDER BY expense_date DESC, created_at DESC')
        .all() as unknown as ExpenseRecord[];
      incomes = db
        .prepare('SELECT * FROM finance_income ORDER BY income_date DESC, created_at DESC')
        .all() as unknown as FinanceIncomeRecord[];
      refunds = db
        .prepare('SELECT * FROM refunds ORDER BY created_at DESC')
        .all() as unknown as RefundRecord[];
      tournaments = db
        .prepare('SELECT * FROM tournaments ORDER BY is_featured DESC')
        .all() as unknown as TournamentRecord[];
      categories = db
        .prepare('SELECT * FROM tournament_categories ORDER BY sort_order ASC')
        .all() as unknown as TournamentCategoryRecord[];
    }

    const regById = new Map(registrations.map((r) => [r.id, r]));
    const refundByRegId = new Map(refunds.map((rf) => [rf.registration_id, rf]));

    const transactions = ledgerRows.map((row) => {
      const reg = regById.get(row.registration_id);
      const rf = refundByRegId.get(row.registration_id);
      return {
        id: row.id,
        registration_id: row.registration_id,
        tournament_id: reg?.tournament_id,
        player_name: reg?.player_name ?? 'Player',
        player_email: reg?.email,
        category_name: reg?.category_name ?? 'Tournament',
        gateway: row.gateway,
        order_id: row.order_id,
        payment_id: row.payment_id,
        amount_inr: Number(row.amount_inr || 0),
        status: row.status,
        refund_status: rf?.status ?? null,
        verified_by_server: row.verified_by_server,
        created_at: row.created_at,
      };
    });

    const tournamentRevenueInr = ledgerRows
      .filter((r) => r.status === 'paid_verified')
      .reduce((s, r) => s + Number(r.amount_inr || 0), 0);
    const academyRevenueInr = incomes
      .filter((i) => i.source_type === 'academy' && i.status === 'received')
      .reduce((s, i) => s + Number(i.amount_inr || 0), 0);
    const sponsorshipIncomeInr = incomes
      .filter((i) => i.source_type === 'sponsorship' && i.status === 'received')
      .reduce((s, i) => s + Number(i.amount_inr || 0), 0);
    const otherIncomeInr = incomes
      .filter((i) => i.source_type === 'other' && i.status === 'received')
      .reduce((s, i) => s + Number(i.amount_inr || 0), 0);
    const totalIncomeInr =
      tournamentRevenueInr + academyRevenueInr + sponsorshipIncomeInr + otherIncomeInr;

    const activeExpenses = expenses.filter((e) => !Boolean(e.is_archived));
    const paidExpensesInr = activeExpenses
      .filter((e) => e.payment_status === 'paid')
      .reduce((s, e) => s + Number(e.amount_inr || 0), 0);
    const unpaidExpensesInr = activeExpenses
      .filter((e) => e.payment_status === 'unpaid')
      .reduce((s, e) => s + Number(e.amount_inr || 0), 0);
    const totalExpensesInr = paidExpensesInr + unpaidExpensesInr;

    const pendingPaymentsInr =
      ledgerRows
        .filter((r) => r.status === 'pending_payment')
        .reduce((s, r) => s + Number(r.amount_inr || 0), 0) +
      incomes
        .filter((i) => i.status === 'pending')
        .reduce((s, i) => s + Number(i.amount_inr || 0), 0);

    const refundsTotalInr = refunds.reduce((s, r) => s + Number(r.amount_inr || 0), 0);
    const netFinancialPositionInr = totalIncomeInr - totalExpensesInr - refundsTotalInr;

    const tournamentReports = tournaments
      .filter((t) => !Boolean(t.is_archived))
      .map((t) => {
        const tRegs = registrations.filter((r) => r.tournament_id === t.id);
        const paidRegs = tRegs.filter((r) => r.payment_status === 'paid_verified');
        const expectedRevenueInr = tRegs
          .filter((r) => r.payment_status !== 'cancelled' && r.payment_status !== 'refunded')
          .reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0);
        const actualRevenueInr = paidRegs.reduce(
          (s, r) => s + Number(r.entry_fee_inr || 0),
          0
        );
        const sponsorshipInr = incomes
          .filter(
            (i) =>
              i.tournament_id === t.id &&
              i.source_type === 'sponsorship' &&
              i.status === 'received'
          )
          .reduce((s, i) => s + Number(i.amount_inr || 0), 0);
        const expensesInr = activeExpenses
          .filter((e) => e.tournament_id === t.id)
          .reduce((s, e) => s + Number(e.amount_inr || 0), 0);
        const refundsInr = refunds
          .filter((rf) => rf.tournament_id === t.id)
          .reduce((s, rf) => s + Number(rf.amount_inr || 0), 0);
        const tCats = categories.filter((c) => c.tournament_id === t.id);
        const summedCatPrizes = tCats.reduce(
          (s, c) =>
            s +
            Number(c.first_prize_inr || 0) +
            Number(c.second_prize_inr || 0) +
            Number(c.third_prize_inr || 0),
          0
        );
        const prizeCommitmentsInr =
          summedCatPrizes > 0 ? summedCatPrizes : Number(t.prize_pool_inr || 0);
        const netProfitLossInr =
          actualRevenueInr + sponsorshipInr - expensesInr - refundsInr - prizeCommitmentsInr;

        return {
          tournamentId: t.id,
          title: t.title,
          totalRegistrations: tRegs.filter((r) => r.payment_status !== 'cancelled').length,
          paidRegistrations: paidRegs.length,
          expectedRevenueInr,
          actualRevenueInr,
          sponsorshipInr,
          expensesInr,
          refundsInr,
          prizeCommitmentsInr,
          netProfitLossInr,
          categories: tCats.map((cat) => {
            const catRegs = tRegs.filter((r) => r.category_id === cat.category_key);
            const catPaid = catRegs.filter((r) => r.payment_status === 'paid_verified');
            return {
              categoryId: cat.category_key,
              name: cat.name,
              registrations: catRegs.filter((r) => r.payment_status !== 'cancelled').length,
              paidRegistrations: catPaid.length,
              expectedInr: catRegs
                .filter((r) => r.payment_status !== 'cancelled' && r.payment_status !== 'refunded')
                .reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0),
              actualInr: catPaid.reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0),
            };
          }),
        };
      });

    return {
      summary: {
        totalIncomeInr,
        tournamentRevenueInr,
        academyRevenueInr,
        sponsorshipIncomeInr,
        otherIncomeInr,
        totalExpensesInr,
        paidExpensesInr,
        unpaidExpensesInr,
        pendingPaymentsInr,
        refundsTotalInr,
        netFinancialPositionInr,
      },
      transactions,
      expenses,
      incomes,
      refunds,
      tournamentReports,
    };
  },

  async getAdminOverview() {
    const sb = getSupabaseAdmin();
    if (sb) {
      const [
        usersRes,
        regsRes,
        ledgerRes,
        inqRes,
        waitRes,
        auditRes,
        trnRes,
        catRes,
        expRes,
        incRes,
        refRes,
      ] = await Promise.all([
        sb
          .from('users')
          .select(
            'id, username, full_name, first_name, last_name, district, state, email, phone, city, role, panel_permissions, is_active, department, designation, ckc_player_id, player_id_status, created_at, photo_path, aadhaar_photo_path, agreed_to_club_terms, agreed_at, aadhaar_masked'
          )
          .order('created_at', { ascending: false }),
        sb
          .from('tournament_registrations')
          .select('*')
          .order('created_at', { ascending: false }),
        sb
          .from('finance_ledger')
          .select('*')
          .order('created_at', { ascending: false }),
        sb
          .from('inquiries')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .limit(25),
        sb.from('academy_waitlist').select('id', { count: 'exact', head: true }),
        sb
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(12),
        sb.from('tournaments').select('*').order('is_featured', { ascending: false }),
        sb.from('tournament_categories').select('*').order('sort_order', { ascending: true }),
        sb.from('expenses').select('*'),
        sb.from('finance_income').select('*'),
        sb.from('refunds').select('*'),
      ]);

      return computeDashboardOverview({
        users: (usersRes.data ?? []) as UserRecord[],
        registrations: (regsRes.data ?? []) as RegistrationRecord[],
        ledgerRows: (ledgerRes.data ?? []) as FinanceLedgerRow[],
        recentInquiries: (inqRes.data ?? []) as InquiryRecord[],
        totalInquiries: inqRes.count ?? (inqRes.data?.length ?? 0),
        totalWaitlist: waitRes.count ?? 0,
        recentAdminActivity: (auditRes.data ?? []) as AuditLogRecord[],
        tournaments: (trnRes.data ?? []) as TournamentRecord[],
        categories: (catRes.data ?? []) as TournamentCategoryRecord[],
        expenses: (expRes.data ?? []) as ExpenseRecord[],
        incomes: (incRes.data ?? []) as FinanceIncomeRecord[],
        refunds: (refRes.data ?? []) as RefundRecord[],
      });
    }

    const db = getDb();
    const users = db
      .prepare('SELECT * FROM users ORDER BY created_at DESC')
      .all() as unknown as UserRecord[];
    const registrations = db
      .prepare('SELECT * FROM tournament_registrations ORDER BY created_at DESC')
      .all() as unknown as RegistrationRecord[];
    const ledgerRows = db
      .prepare('SELECT * FROM finance_ledger ORDER BY created_at DESC')
      .all() as unknown as FinanceLedgerRow[];
    const inquiryCount = db
      .prepare('SELECT COUNT(*) AS count FROM inquiries')
      .get() as { count: number };
    const waitlistCount = db
      .prepare('SELECT COUNT(*) AS count FROM academy_waitlist')
      .get() as { count: number };
    const recentInquiries = db
      .prepare('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 25')
      .all() as unknown as InquiryRecord[];
    const auditLogs = await ckcRepository.listAuditLogs(12);
    const tournaments = db
      .prepare('SELECT * FROM tournaments ORDER BY is_featured DESC')
      .all() as unknown as TournamentRecord[];
    const categories = db
      .prepare('SELECT * FROM tournament_categories ORDER BY sort_order ASC')
      .all() as unknown as TournamentCategoryRecord[];
    const expenses = db
      .prepare('SELECT * FROM expenses')
      .all() as unknown as ExpenseRecord[];
    const incomes = db
      .prepare('SELECT * FROM finance_income')
      .all() as unknown as FinanceIncomeRecord[];
    const refunds = db
      .prepare('SELECT * FROM refunds')
      .all() as unknown as RefundRecord[];

    return computeDashboardOverview({
      users,
      registrations,
      ledgerRows,
      recentInquiries,
      totalInquiries: inquiryCount.count,
      totalWaitlist: waitlistCount.count,
      recentAdminActivity: auditLogs,
      tournaments,
      categories,
      expenses,
      incomes,
      refunds,
    });
  },

  async getCmsState(): Promise<{
    draft: SiteCmsConfig;
    published: SiteCmsConfig;
    hasUnpublishedChanges: boolean;
    updatedAtIso?: string;
    publishedAtIso?: string;
  }> {
    const sb = getSupabaseAdmin();
    let row: {
      id: string;
      draft_config: SiteCmsConfig | string;
      published_config: SiteCmsConfig | string;
      updated_at?: string;
      published_at?: string | null;
    } | null = null;

    if (sb) {
      const { data, error } = await sb
        .from('site_settings')
        .select('*')
        .eq('id', 'main')
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      row = data as typeof row;
    } else {
      row =
        (getDb()
          .prepare('SELECT * FROM site_settings WHERE id = ?')
          .get('main') as unknown as typeof row) ?? null;
    }

    if (!row) {
      return {
        draft: DEFAULT_SITE_CMS_CONFIG,
        published: DEFAULT_SITE_CMS_CONFIG,
        hasUnpublishedChanges: false,
      };
    }

    const draft = mergeCmsConfig(parseJsonValue(row.draft_config, DEFAULT_SITE_CMS_CONFIG));
    const published = mergeCmsConfig(
      parseJsonValue(row.published_config, DEFAULT_SITE_CMS_CONFIG)
    );
    return {
      draft,
      published,
      hasUnpublishedChanges: JSON.stringify(draft) !== JSON.stringify(published),
      updatedAtIso: row.updated_at,
      publishedAtIso: row.published_at ?? undefined,
    };
  },

  async saveCmsDraft(params: {
    draft: SiteCmsConfig;
    updatedBy: string;
  }) {
    const normalized = mergeCmsConfig(params.draft);
    const nowIso = new Date().toISOString();
    const current = await this.getCmsState();
    const sb = getSupabaseAdmin();

    if (sb) {
      const { error } = await sb.from('site_settings').upsert({
        id: 'main',
        draft_config: normalized,
        published_config: current.published,
        updated_by: params.updatedBy,
        updated_at: nowIso,
        published_at: current.publishedAtIso ?? null,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return this.getCmsState();
    }

    getDb()
      .prepare(
        `INSERT INTO site_settings (id, draft_config, published_config, updated_by, updated_at, published_at)
         VALUES ('main', ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           draft_config = excluded.draft_config,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .run(
        JSON.stringify(normalized),
        JSON.stringify(current.published),
        params.updatedBy,
        nowIso,
        current.publishedAtIso ?? null
      );

    return this.getCmsState();
  },

  async publishCmsSite(publishedBy: string) {
    const current = await this.getCmsState();
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();

    if (sb) {
      const { error } = await sb.from('site_settings').upsert({
        id: 'main',
        draft_config: current.draft,
        published_config: current.draft,
        updated_by: publishedBy,
        updated_at: nowIso,
        published_by: publishedBy,
        published_at: nowIso,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return this.getCmsState();
    }

    getDb()
      .prepare(
        `INSERT INTO site_settings (id, draft_config, published_config, updated_by, updated_at, published_by, published_at)
         VALUES ('main', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           published_config = excluded.published_config,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at,
           published_by = excluded.published_by,
           published_at = excluded.published_at`
      )
      .run(
        JSON.stringify(current.draft),
        JSON.stringify(current.draft),
        publishedBy,
        nowIso,
        publishedBy,
        nowIso
      );

    return this.getCmsState();
  },

  async discardCmsDraft(updatedBy: string) {
    const current = await this.getCmsState();
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();

    if (sb) {
      const { error } = await sb.from('site_settings').upsert({
        id: 'main',
        draft_config: current.published,
        published_config: current.published,
        updated_by: updatedBy,
        updated_at: nowIso,
        published_at: current.publishedAtIso ?? null,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return this.getCmsState();
    }

    getDb()
      .prepare(
        `INSERT INTO site_settings (id, draft_config, published_config, updated_by, updated_at, published_at)
         VALUES ('main', ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           draft_config = excluded.draft_config,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .run(
        JSON.stringify(current.published),
        JSON.stringify(current.published),
        updatedBy,
        nowIso,
        current.publishedAtIso ?? null
      );

    return this.getCmsState();
  },

  async listEmailCampaigns(limit = 50): Promise<EmailCampaignRecord[]> {
    const safeLimit = Math.max(1, Math.min(limit, 200));
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('email_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return ((data ?? []) as EmailCampaignRecord[]).map((c) => ({
        ...c,
        recipient_sample: parseStringArray(c.recipient_sample),
      }));
    }

    const rows = getDb()
      .prepare('SELECT * FROM email_campaigns ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as unknown as EmailCampaignRecord[];
    return rows.map((c) => ({
      ...c,
      recipient_sample: parseStringArray(c.recipient_sample),
    }));
  },

  async createEmailCampaign(campaign: EmailCampaignRecord): Promise<EmailCampaignRecord> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('email_campaigns')
        .insert({
          id: campaign.id,
          template_key: campaign.template_key,
          target_group: campaign.target_group,
          tournament_id: campaign.tournament_id,
          subject: campaign.subject,
          body_text: campaign.body_text,
          recipient_count: campaign.recipient_count,
          sent_count: campaign.sent_count,
          failed_count: campaign.failed_count,
          delivery_status: campaign.delivery_status,
          recipient_sample: campaign.recipient_sample,
          error_summary: campaign.error_summary,
          sent_by: campaign.sent_by,
          created_at: campaign.created_at,
        })
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      const row = data as EmailCampaignRecord;
      return {
        ...row,
        recipient_sample: parseStringArray(row.recipient_sample),
      };
    }

    getDb()
      .prepare(
        `INSERT INTO email_campaigns (
          id, template_key, target_group, tournament_id, subject, body_text,
          recipient_count, sent_count, failed_count, delivery_status, recipient_sample,
          error_summary, sent_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        campaign.id,
        campaign.template_key,
        campaign.target_group,
        campaign.tournament_id ?? null,
        campaign.subject,
        campaign.body_text,
        campaign.recipient_count,
        campaign.sent_count,
        campaign.failed_count,
        campaign.delivery_status,
        JSON.stringify(campaign.recipient_sample ?? []),
        campaign.error_summary ?? null,
        campaign.sent_by ?? null,
        campaign.created_at
      );

    return campaign;
  },

  async listTournamentResults(options?: {
    tournamentId?: string;
    onlyPublished?: boolean;
  }): Promise<TournamentResultRecord[]> {
    const sb = getSupabaseAdmin();
    if (sb) {
      let query = sb
        .from('tournament_results')
        .select('*')
        .order('rank_position', { ascending: true });
      if (options?.tournamentId) query = query.eq('tournament_id', options.tournamentId);
      if (options?.onlyPublished) query = query.eq('is_published', true);
      const { data, error } = await query;
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as TournamentResultRecord[]) ?? [];
    }

    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (options?.tournamentId) {
      clauses.push('tournament_id = ?');
      params.push(options.tournamentId);
    }
    if (options?.onlyPublished) {
      clauses.push('is_published = 1');
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return getDb()
      .prepare(
        `SELECT * FROM tournament_results ${where} ORDER BY tournament_id ASC, category_key ASC, rank_position ASC`
      )
      .all(...params) as unknown as TournamentResultRecord[];
  },

  async findTournamentResultById(id: string): Promise<TournamentResultRecord | null> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_results')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as TournamentResultRecord | null) ?? null;
    }

    const row = getDb()
      .prepare('SELECT * FROM tournament_results WHERE id = ?')
      .get(id) as unknown as TournamentResultRecord | undefined;
    return row ?? null;
  },

  async upsertTournamentResult(entry: TournamentResultRecord): Promise<TournamentResultRecord> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_results')
        .upsert(
          {
            id: entry.id,
            tournament_id: entry.tournament_id,
            category_key: entry.category_key,
            registration_id: entry.registration_id,
            ckc_player_id: entry.ckc_player_id,
            player_name: entry.player_name,
            rank_position: entry.rank_position,
            score_points: entry.score_points,
            cash_prize_inr: entry.cash_prize_inr,
            award_title: entry.award_title,
            certificate_code: entry.certificate_code,
            is_published: Boolean(entry.is_published),
            notes: entry.notes,
            created_by: entry.created_by,
            created_at: entry.created_at,
            updated_at: entry.updated_at,
          },
          { onConflict: 'tournament_id,category_key,rank_position' }
        )
        .select('*')
        .single();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return data as TournamentResultRecord;
    }

    getDb()
      .prepare(
        `INSERT INTO tournament_results (
          id, tournament_id, category_key, registration_id, ckc_player_id, player_name,
          rank_position, score_points, cash_prize_inr, award_title, certificate_code,
          is_published, notes, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(tournament_id, category_key, rank_position) DO UPDATE SET
          registration_id = excluded.registration_id,
          ckc_player_id = excluded.ckc_player_id,
          player_name = excluded.player_name,
          score_points = excluded.score_points,
          cash_prize_inr = excluded.cash_prize_inr,
          award_title = excluded.award_title,
          notes = excluded.notes,
          updated_at = excluded.updated_at`
      )
      .run(
        entry.id,
        entry.tournament_id,
        entry.category_key,
        entry.registration_id ?? null,
        entry.ckc_player_id ?? null,
        entry.player_name,
        entry.rank_position,
        entry.score_points ?? null,
        entry.cash_prize_inr,
        entry.award_title,
        entry.certificate_code,
        entry.is_published ? 1 : 0,
        entry.notes ?? null,
        entry.created_by ?? null,
        entry.created_at,
        entry.updated_at
      );

    const saved = getDb()
      .prepare(
        'SELECT * FROM tournament_results WHERE tournament_id = ? AND category_key = ? AND rank_position = ?'
      )
      .get(entry.tournament_id, entry.category_key, entry.rank_position) as unknown as TournamentResultRecord;
    return saved ?? entry;
  },

  async setCategoryResultsPublished(params: {
    tournamentId: string;
    categoryKey: string;
    isPublished: boolean;
  }): Promise<number> {
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tournament_results')
        .update({ is_published: params.isPublished, updated_at: nowIso })
        .eq('tournament_id', params.tournamentId)
        .eq('category_key', params.categoryKey)
        .select('id');
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data ?? []).length;
    }

    const res = getDb()
      .prepare(
        'UPDATE tournament_results SET is_published = ?, updated_at = ? WHERE tournament_id = ? AND category_key = ?'
      )
      .run(params.isPublished ? 1 : 0, nowIso, params.tournamentId, params.categoryKey);
    return Number(res.changes ?? 0);
  },

  async deleteTournamentResult(id: string): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { count, error } = await sb
        .from('tournament_results')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (count ?? 0) > 0;
    }

    const res = getDb().prepare('DELETE FROM tournament_results WHERE id = ?').run(id);
    return Number(res.changes ?? 0) > 0;
  },

  async getClubSettings(): Promise<ClubSettingsConfig> {
    const sb = getSupabaseAdmin();
    let row: { draft_config: Partial<ClubSettingsConfig> | string } | null = null;
    if (sb) {
      const { data, error } = await sb
        .from('site_settings')
        .select('draft_config')
        .eq('id', 'club_settings')
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      row = data as typeof row;
    } else {
      row =
        (getDb()
          .prepare('SELECT draft_config FROM site_settings WHERE id = ?')
          .get('club_settings') as unknown as typeof row) ?? null;
    }

    if (!row) return DEFAULT_CLUB_SETTINGS;
    return {
      ...DEFAULT_CLUB_SETTINGS,
      ...parseJsonValue<Partial<ClubSettingsConfig>>(row.draft_config, {}),
    };
  },

  async saveClubSettings(params: {
    settings: ClubSettingsConfig;
    updatedBy: string;
  }): Promise<ClubSettingsConfig> {
    const normalized: ClubSettingsConfig = { ...DEFAULT_CLUB_SETTINGS, ...params.settings };
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();

    if (sb) {
      const { error } = await sb.from('site_settings').upsert({
        id: 'club_settings',
        draft_config: normalized,
        published_config: normalized,
        updated_by: params.updatedBy,
        updated_at: nowIso,
        published_by: params.updatedBy,
        published_at: nowIso,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return normalized;
    }

    getDb()
      .prepare(
        `INSERT INTO site_settings (id, draft_config, published_config, updated_by, updated_at, published_by, published_at)
         VALUES ('club_settings', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           draft_config = excluded.draft_config,
           published_config = excluded.published_config,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at,
           published_by = excluded.published_by,
           published_at = excluded.published_at`
      )
      .run(
        JSON.stringify(normalized),
        JSON.stringify(normalized),
        params.updatedBy,
        nowIso,
        params.updatedBy,
        nowIso
      );

    return normalized;
  },

  async findLatestEmailOtp(
    email: string,
    purpose: 'register_verify' | 'password_reset'
  ): Promise<{
    id: string;
    email: string;
    purpose: string;
    code_hash: string;
    expires_at: string;
    resend_available_at: string;
    verified_at: string | null;
    consumed_at: string | null;
    attempts: number;
    created_at: string;
  } | null> {
    const cleanEmail = email.trim().toLowerCase();
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('email_otps')
        .select('*')
        .eq('email', cleanEmail)
        .eq('purpose', purpose)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return (data as {
        id: string;
        email: string;
        purpose: string;
        code_hash: string;
        expires_at: string;
        resend_available_at: string;
        verified_at: string | null;
        consumed_at: string | null;
        attempts: number;
        created_at: string;
      } | null) ?? null;
    }

    const row = getDb()
      .prepare(
        'SELECT * FROM email_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(cleanEmail, purpose) as
      | {
          id: string;
          email: string;
          purpose: string;
          code_hash: string;
          expires_at: string;
          resend_available_at: string;
          verified_at: string | null;
          consumed_at: string | null;
          attempts: number;
          created_at: string;
        }
      | undefined;
    return row ?? null;
  },

  async createEmailOtp(otp: {
    id: string;
    email: string;
    purpose: 'register_verify' | 'password_reset';
    code_hash: string;
    expires_at: string;
    resend_available_at: string;
    created_at: string;
  }): Promise<void> {
    const cleanEmail = otp.email.trim().toLowerCase();
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('email_otps').insert({
        id: otp.id,
        email: cleanEmail,
        purpose: otp.purpose,
        code_hash: otp.code_hash,
        expires_at: otp.expires_at,
        resend_available_at: otp.resend_available_at,
        attempts: 0,
        created_at: otp.created_at,
      });
      if (error) throw new Error(`Supabase error: ${error.message}`);
      return;
    }

    getDb()
      .prepare(
        `INSERT INTO email_otps (
          id, email, purpose, code_hash, expires_at, resend_available_at, attempts, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        otp.id,
        cleanEmail,
        otp.purpose,
        otp.code_hash,
        otp.expires_at,
        otp.resend_available_at,
        otp.created_at
      );
  },

  async incrementEmailOtpAttempt(id: string): Promise<void> {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb
        .from('email_otps')
        .select('attempts')
        .eq('id', id)
        .maybeSingle();
      const nextAttempts = Number((data as { attempts?: number } | null)?.attempts ?? 0) + 1;
      await sb.from('email_otps').update({ attempts: nextAttempts }).eq('id', id);
      return;
    }

    getDb()
      .prepare('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?')
      .run(id);
  },

  async markEmailOtpVerified(id: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from('email_otps').update({ verified_at: nowIso }).eq('id', id);
      return;
    }

    getDb()
      .prepare('UPDATE email_otps SET verified_at = ? WHERE id = ?')
      .run(nowIso, id);
  },

  async consumeEmailOtp(id: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from('email_otps').update({ consumed_at: nowIso }).eq('id', id);
      return;
    }

    getDb()
      .prepare('UPDATE email_otps SET consumed_at = ? WHERE id = ?')
      .run(nowIso, id);
  },
};

function mergeCmsConfig(raw: Partial<SiteCmsConfig> | null | undefined): SiteCmsConfig {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    branding: { ...DEFAULT_SITE_CMS_CONFIG.branding, ...(input.branding ?? {}) },
    hero: { ...DEFAULT_SITE_CMS_CONFIG.hero, ...(input.hero ?? {}) },
    marquee: {
      items: Array.isArray(input.marquee?.items)
        ? input.marquee.items.map(String).filter(Boolean)
        : DEFAULT_SITE_CMS_CONFIG.marquee.items,
    },
    about: { ...DEFAULT_SITE_CMS_CONFIG.about, ...(input.about ?? {}) },
    faqs: Array.isArray(input.faqs) ? input.faqs : DEFAULT_SITE_CMS_CONFIG.faqs,
    sponsors: Array.isArray(input.sponsors) ? input.sponsors : DEFAULT_SITE_CMS_CONFIG.sponsors,
    navigation:
      Array.isArray(input.navigation) && input.navigation.length > 0
        ? input.navigation
        : DEFAULT_SITE_CMS_CONFIG.navigation,
    footer: { ...DEFAULT_SITE_CMS_CONFIG.footer, ...(input.footer ?? {}) },
    seo: { ...DEFAULT_SITE_CMS_CONFIG.seo, ...(input.seo ?? {}) },
    sections: { ...DEFAULT_SITE_CMS_CONFIG.sections, ...(input.sections ?? {}) },
  };
}

function parseJsonValue<T>(raw: T | string | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildManagedTournaments(
  tournaments: TournamentRecord[],
  categories: TournamentCategoryRecord[],
  registrations: RegistrationRecord[]
) {
  return tournaments.map((t) => {
    const tRegs = registrations.filter((r) => r.tournament_id === t.id);
    const tCats = categories
      .filter((c) => c.tournament_id === t.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => {
        const cRegs = tRegs.filter((r) => r.category_id === c.category_key);
        const paid = cRegs.filter((r) => r.payment_status === 'paid_verified');
        const pending = cRegs.filter((r) => r.payment_status === 'pending_payment');
        const waitlisted = cRegs.filter((r) => Boolean(r.is_waitlisted));
        return {
          id: c.id,
          tournamentId: c.tournament_id,
          categoryKey: c.category_key,
          name: c.name,
          dayLabel: c.day_label,
          eventDate: c.event_date ?? undefined,
          scheduleText: c.schedule_text ?? undefined,
          registrationDeadline: c.registration_deadline ?? undefined,
          entryFeeInr: Number(c.entry_fee_inr),
          maxSeats: c.max_seats ?? null,
          minAge: c.min_age ?? null,
          maxAge: c.max_age ?? null,
          eligibilityNote: c.eligibility_note,
          categoryPrizePoolInr: Number(c.category_prize_pool_inr),
          firstPrizeInr: Number(c.first_prize_inr),
          secondPrizeInr: Number(c.second_prize_inr),
          thirdPrizeInr: Number(c.third_prize_inr),
          meritRecognition: c.merit_recognition,
          isEnabled: Boolean(c.is_enabled),
          registrationOpen: Boolean(c.registration_open),
          sortOrder: Number(c.sort_order),
          updatedAtIso: c.updated_at,
          stats: {
            totalCount: cRegs.filter((r) => r.payment_status !== 'cancelled').length,
            paidCount: paid.length,
            pendingCount: pending.length,
            waitlistCount: waitlisted.length,
            collectedInr: paid.reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0),
          },
        };
      });

    const galleryRaw = parseJsonValue<string[]>(t.gallery_paths, []);
    const galleryUrls = galleryRaw
      .map((p) => resolveTournamentImageUrl(t.id, p))
      .filter((u): u is string => Boolean(u));

    const paidTotal = tRegs.filter((r) => r.payment_status === 'paid_verified');

    return {
      id: t.id,
      slug: t.slug ?? undefined,
      title: t.title,
      seasonLabel: t.season_label ?? undefined,
      description: t.description,
      organizer: t.organizer,
      contactEmail: t.contact_email ?? undefined,
      contactPhone: t.contact_phone ?? undefined,
      posterUrl: resolveTournamentImageUrl(t.id, t.poster_path),
      galleryUrls,
      startDateLabel: t.start_date_label,
      startDateIso: t.start_date_iso,
      registrationOpenAt: t.registration_open_at ?? undefined,
      registrationCloseAt: t.registration_close_at ?? undefined,
      venue: t.venue,
      formatSummary: t.format_summary,
      timeControl: t.time_control,
      rounds: t.rounds,
      rulesText: t.rules_text ?? undefined,
      eligibilityText: t.eligibility_text ?? undefined,
      capacity: t.capacity ?? null,
      defaultFeeInr: Number(t.default_fee_inr),
      prizePoolInr: Number(t.prize_pool_inr),
      prizeSummaryNote: t.prize_summary_note ?? undefined,
      sponsors: parseJsonValue(t.sponsors, []),
      status: t.status,
      isPublished: Boolean(t.is_published),
      isFeatured: Boolean(t.is_featured),
      isArchived: Boolean(t.is_archived),
      createdAtIso: t.created_at,
      updatedAtIso: t.updated_at,
      categories: tCats,
      stats: {
        totalRegistrations: tRegs.filter((r) => r.payment_status !== 'cancelled').length,
        paidRegistrations: paidTotal.length,
        collectedRevenueInr: paidTotal.reduce(
          (s, r) => s + Number(r.entry_fee_inr || 0),
          0
        ),
      },
    };
  });
}

interface FinanceLedgerRow {
  id: string;
  registration_id: string;
  gateway: string;
  order_id: string;
  payment_id: string | null;
  amount_inr: number;
  status: string;
  verified_by_server: boolean | number;
  created_at: string;
}

function safeJsonParse(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const SEASON2_CATEGORIES_META: { id: string; label: string }[] = [
  { id: 'u19', label: 'Under 19' },
  { id: 'u15', label: 'Under 15' },
  { id: 'u13', label: 'Under 13' },
  { id: 'open', label: 'Open Category' },
];

function computeDashboardOverview(input: {
  users: UserRecord[];
  registrations: RegistrationRecord[];
  ledgerRows: FinanceLedgerRow[];
  recentInquiries: InquiryRecord[];
  totalInquiries: number;
  totalWaitlist: number;
  recentAdminActivity: AuditLogRecord[];
  tournaments: TournamentRecord[];
  categories: TournamentCategoryRecord[];
  expenses: ExpenseRecord[];
  incomes: FinanceIncomeRecord[];
  refunds: RefundRecord[];
}) {
  const {
    users,
    registrations,
    ledgerRows,
    recentInquiries,
    totalInquiries,
    totalWaitlist,
    recentAdminActivity,
    tournaments,
    categories,
    expenses,
    incomes,
    refunds,
  } = input;

  const totalWebsiteUsers = users.length;
  const totalRegisteredPlayers = users.filter((u) => u.role === 'player').length;
  const totalTournamentRegistrations = registrations.length;
  const confirmedRegistrations = registrations.filter(
    (r) => r.payment_status === 'paid_verified'
  ).length;
  const pendingRegistrations = registrations.filter(
    (r) => r.payment_status === 'pending_payment'
  ).length;

  const verifiedLedgerInr = ledgerRows
    .filter((r) => r.status === 'paid_verified')
    .reduce((sum, r) => sum + Number(r.amount_inr || 0), 0);
  const receivedOtherIncomeInr = incomes
    .filter((i) => i.status === 'received')
    .reduce((sum, i) => sum + Number(i.amount_inr || 0), 0);
  const verifiedRevenueInr = verifiedLedgerInr + receivedOtherIncomeInr;

  const pendingRevenueInr =
    ledgerRows
      .filter((r) => r.status === 'pending_payment')
      .reduce((sum, r) => sum + Number(r.amount_inr || 0), 0) +
    incomes
      .filter((i) => i.status === 'pending')
      .reduce((sum, i) => sum + Number(i.amount_inr || 0), 0);

  const totalExpensesInr = expenses
    .filter((e) => !Boolean(e.is_archived))
    .reduce((sum, e) => sum + Number(e.amount_inr || 0), 0);
  const refundsTotalInr = refunds.reduce((sum, r) => sum + Number(r.amount_inr || 0), 0);
  const netBalanceInr = verifiedRevenueInr - totalExpensesInr - refundsTotalInr;

  const regById = new Map(registrations.map((r) => [r.id, r]));
  const refundByRegId = new Map(refunds.map((rf) => [rf.registration_id, rf]));
  const recentTransactions = ledgerRows.slice(0, 10).map((row) => {
    const reg = regById.get(row.registration_id);
    const rf = refundByRegId.get(row.registration_id);
    return {
      id: row.id,
      registration_id: row.registration_id,
      tournament_id: reg?.tournament_id,
      player_name: reg?.player_name ?? 'Player',
      player_email: reg?.email,
      category_name: reg?.category_name ?? 'Tournament',
      gateway: row.gateway,
      order_id: row.order_id,
      payment_id: row.payment_id,
      amount_inr: Number(row.amount_inr || 0),
      status: row.status,
      refund_status: rf?.status ?? null,
      verified_by_server: row.verified_by_server,
      created_at: row.created_at,
    };
  });

  // Last 14 days registration + revenue series from real DB timestamps
  const dayBuckets = new Map<
    string,
    { dateLabel: string; registrations: number; collectedInr: number; pendingInr: number }
  >();
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(Date.now() - offset * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    dayBuckets.set(key, {
      dateLabel: label,
      registrations: 0,
      collectedInr: 0,
      pendingInr: 0,
    });
  }

  for (const reg of registrations) {
    const key = String(reg.created_at).slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (bucket) {
      bucket.registrations += 1;
      if (reg.payment_status === 'paid_verified') {
        bucket.collectedInr += Number(reg.entry_fee_inr || 0);
      } else if (reg.payment_status === 'pending_payment') {
        bucket.pendingInr += Number(reg.entry_fee_inr || 0);
      }
    }
  }

  const featuredTournament =
    tournaments.find((t) => Boolean(t.is_featured) && !Boolean(t.is_archived)) ??
    tournaments.find((t) => !Boolean(t.is_archived)) ??
    null;

  const activeCategories = featuredTournament
    ? categories
        .filter((c) => c.tournament_id === featuredTournament.id)
        .map((c) => ({ id: c.category_key, label: c.name }))
    : SEASON2_CATEGORIES_META;

  const categoryBreakdown = (activeCategories.length > 0 ? activeCategories : SEASON2_CATEGORIES_META).map((meta) => {
    const items = registrations.filter((r) => r.category_id === meta.id);
    const confirmed = items.filter((r) => r.payment_status === 'paid_verified');
    const pending = items.filter((r) => r.payment_status === 'pending_payment');
    return {
      categoryId: meta.id,
      categoryName: meta.label,
      total: items.length,
      confirmed: confirmed.length,
      pending: pending.length,
      collectedInr: confirmed.reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0),
      expectedInr: items
        .filter((r) => r.payment_status !== 'cancelled')
        .reduce((s, r) => s + Number(r.entry_fee_inr || 0), 0),
    };
  });

  const upcomingTournamentsCount = tournaments.filter(
    (t) =>
      !Boolean(t.is_archived) &&
      Boolean(t.is_published) &&
      ['upcoming', 'registration_open', 'registration_closed', 'ongoing'].includes(
        t.status
      )
  ).length;

  const recentlyRegisteredPlayers = users
    .filter((u) => u.role === 'player')
    .slice(0, 8)
    .map((row) => ({
      id: row.id,
      username: row.username ?? undefined,
      fullName: row.full_name,
      firstName: row.first_name ?? undefined,
      lastName: row.last_name ?? undefined,
      district: row.district ?? undefined,
      state: row.state ?? undefined,
      city: row.city ?? undefined,
      email: row.email,
      phone: row.phone ?? undefined,
      role: row.role,
      panelPermissions: parsePermissions(row.panel_permissions),
      isActive: row.is_active === undefined ? true : Boolean(row.is_active),
      department: row.department ?? undefined,
      designation: row.designation ?? undefined,
      ckcPlayerId: row.ckc_player_id,
      playerIdStatus: row.player_id_status,
      createdAtIso: row.created_at,
    }));

  return {
    metrics: {
      totalRegisteredPlayers,
      totalWebsiteUsers,
      totalTournamentRegistrations,
      confirmedRegistrations,
      pendingRegistrations,
      pendingRevenueInr,
      verifiedRevenueInr,
      totalExpensesInr,
      netBalanceInr,
      upcomingTournamentsCount: Math.max(upcomingTournamentsCount, tournaments.length === 0 ? 1 : 0),
      activeCoursesCount: 0,
      totalInquiries,
      totalWaitlist,
      totalPlayers: totalWebsiteUsers,
      totalRegistrations: totalTournamentRegistrations,
    },
    recentRegistrations: registrations.slice(0, 25),
    recentInquiries,
    recentlyRegisteredPlayers,
    recentTransactions,
    recentAdminActivity,
    registrationChart: Array.from(dayBuckets.values()),
    categoryBreakdown,
  };
}
