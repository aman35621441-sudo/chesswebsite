-- Chess Knight Club (CKC) — Hardened Supabase PostgreSQL Schema
-- Run this script in your Supabase Dashboard -> SQL Editor.

-- 1. Sequence table & hardened atomic function for permanent CKC Player IDs (e.g. CKC-2026-000001)
CREATE TABLE IF NOT EXISTS public.player_id_sequences (
  year INTEGER PRIMARY KEY CHECK (year >= 2024 AND year <= 2100),
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0)
);

CREATE OR REPLACE FUNCTION public.allocate_ckc_player_id(p_year INTEGER DEFAULT 2026)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_seq INTEGER;
BEGIN
  IF p_year < 2024 OR p_year > 2100 THEN
    RAISE EXCEPTION 'Invalid CKC Player ID sequence year: %', p_year;
  END IF;

  INSERT INTO public.player_id_sequences (year, last_seq)
  VALUES (p_year, 1)
  ON CONFLICT (year)
  DO UPDATE SET last_seq = public.player_id_sequences.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN 'CKC-' || p_year::TEXT || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- Restrict SECURITY DEFINER function execution strictly to service_role (never callable by anon/authenticated)
REVOKE ALL ON FUNCTION public.allocate_ckc_player_id(INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.allocate_ckc_player_id(INTEGER) FROM anon;
REVOKE ALL ON FUNCTION public.allocate_ckc_player_id(INTEGER) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_ckc_player_id(INTEGER) TO service_role;

-- 2. Club Users & Player Profiles
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  full_name TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  father_name TEXT,
  mother_name TEXT,
  date_of_birth TEXT CHECK (date_of_birth IS NULL OR date_of_birth ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'),
  aadhaar_masked TEXT,
  aadhaar_hash TEXT UNIQUE,
  district TEXT,
  state TEXT,
  address TEXT,
  photo_path TEXT,
  aadhaar_photo_path TEXT,
  agreed_to_club_terms BOOLEAN NOT NULL DEFAULT FALSE,
  agreed_at TIMESTAMPTZ,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  birth_year INTEGER CHECK (birth_year IS NULL OR (birth_year >= 1920 AND birth_year <= 2025)),
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin', 'finance', 'marketing', 'tournament_manager', 'coach', 'custom')),
  panel_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  department TEXT,
  designation TEXT,
  admin_notes TEXT,
  ckc_player_id TEXT NOT NULL UNIQUE CHECK (ckc_player_id ~ '^CKC-[0-9]{4}-[0-9]{6}$'),
  player_id_status TEXT NOT NULL DEFAULT 'verified' CHECK (player_id_status IN ('pending_verification', 'verified')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tournament Registrations
CREATE TABLE IF NOT EXISTS public.tournament_registrations (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  ckc_player_id TEXT CHECK (ckc_player_id IS NULL OR ckc_player_id ~ '^CKC-[0-9]{4}-[0-9]{6}$'),
  tournament_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  entry_fee_inr INTEGER NOT NULL CHECK (entry_fee_inr > 0),
  player_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  preferred_gateway TEXT NOT NULL CHECK (preferred_gateway IN ('razorpay', 'cashfree', 'phonepe', 'payu')),
  order_id TEXT,
  payment_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (payment_status IN ('pending_payment', 'paid_verified', 'cancelled', 'refunded')),
  verification_mode TEXT NOT NULL DEFAULT 'awaiting_gateway_credentials',
  attendance_status TEXT NOT NULL DEFAULT 'pending' CHECK (attendance_status IN ('pending', 'present', 'absent')),
  is_waitlisted BOOLEAN NOT NULL DEFAULT FALSE,
  registration_status TEXT NOT NULL DEFAULT 'pending' CHECK (registration_status IN ('pending', 'approved', 'rejected', 'cancelled', 'waitlisted')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

-- 4. Finance Ledger
CREATE TABLE IF NOT EXISTS public.finance_ledger (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES public.tournament_registrations(id) ON DELETE CASCADE,
  gateway TEXT NOT NULL CHECK (gateway IN ('razorpay', 'cashfree', 'phonepe', 'payu')),
  order_id TEXT NOT NULL,
  payment_id TEXT,
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  status TEXT NOT NULL CHECK (status IN ('pending_payment', 'paid_verified', 'cancelled', 'refunded')),
  verified_by_server BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. CKC Academy Waitlist
CREATE TABLE IF NOT EXISTS public.academy_waitlist (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  program_id TEXT NOT NULL DEFAULT 'ckc-beginner-4week',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'waitlisted' CHECK (status IN ('waitlisted', 'enrolled', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Contact & Partnership Inquiries
CREATE TABLE IF NOT EXISTS public.inquiries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  organization TEXT,
  category TEXT NOT NULL,
  target_mailbox TEXT NOT NULL,
  message TEXT NOT NULL,
  mail_status TEXT NOT NULL CHECK (mail_status IN ('sent_zoho_smtp', 'stored_smtp_unconfigured', 'smtp_error')),
  mail_error TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'contacted', 'resolved')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Dynamic Club Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('Tournaments', 'Academy', 'Platform')),
  title TEXT NOT NULL,
  date_label TEXT NOT NULL,
  status_tag TEXT NOT NULL,
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Immutable Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  actor_username TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  previous_value JSONB,
  new_value JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Full Tournament Control & Categories
CREATE TABLE IF NOT EXISTS public.tournaments (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE,
  title TEXT NOT NULL,
  season_label TEXT,
  description TEXT NOT NULL,
  organizer TEXT NOT NULL DEFAULT 'Chess Knight Club',
  contact_email TEXT,
  contact_phone TEXT,
  poster_path TEXT,
  gallery_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_date_label TEXT NOT NULL,
  start_date_iso TEXT NOT NULL,
  registration_open_at TEXT,
  registration_close_at TEXT,
  venue TEXT NOT NULL DEFAULT 'To be confirmed',
  format_summary TEXT NOT NULL,
  time_control TEXT NOT NULL DEFAULT 'To be confirmed',
  rounds TEXT NOT NULL DEFAULT 'To be confirmed',
  rules_text TEXT,
  eligibility_text TEXT,
  capacity INTEGER,
  default_fee_inr INTEGER NOT NULL DEFAULT 300 CHECK (default_fee_inr >= 0),
  prize_pool_inr INTEGER NOT NULL DEFAULT 0 CHECK (prize_pool_inr >= 0),
  prize_summary_note TEXT,
  sponsors JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (
    status IN ('draft', 'upcoming', 'registration_open', 'registration_closed', 'full', 'ongoing', 'completed', 'cancelled', 'postponed')
  ),
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tournament_categories (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  name TEXT NOT NULL,
  day_label TEXT NOT NULL,
  event_date TEXT,
  schedule_text TEXT,
  registration_deadline TEXT,
  entry_fee_inr INTEGER NOT NULL CHECK (entry_fee_inr >= 0),
  max_seats INTEGER CHECK (max_seats IS NULL OR max_seats > 0),
  min_age INTEGER CHECK (min_age IS NULL OR min_age >= 0),
  max_age INTEGER CHECK (max_age IS NULL OR max_age >= 0),
  eligibility_note TEXT NOT NULL,
  category_prize_pool_inr INTEGER NOT NULL DEFAULT 0 CHECK (category_prize_pool_inr >= 0),
  first_prize_inr INTEGER NOT NULL DEFAULT 0 CHECK (first_prize_inr >= 0),
  second_prize_inr INTEGER NOT NULL DEFAULT 0 CHECK (second_prize_inr >= 0),
  third_prize_inr INTEGER NOT NULL DEFAULT 0 CHECK (third_prize_inr >= 0),
  merit_recognition TEXT NOT NULL DEFAULT '4th – 10th Place: Medal + Certificate (no cash prize)',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  registration_open BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_category_key UNIQUE (tournament_id, category_key)
);

-- 10. Finance: Expenses, Sponsorship/Academy Income & Refunds
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  tournament_id TEXT REFERENCES public.tournaments(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  expense_date TEXT NOT NULL,
  description TEXT NOT NULL,
  vendor TEXT,
  receipt_path TEXT,
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'unpaid')),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.finance_income (
  id TEXT PRIMARY KEY,
  tournament_id TEXT REFERENCES public.tournaments(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('sponsorship', 'academy', 'other')),
  payer_name TEXT NOT NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  income_date TEXT NOT NULL,
  reference_note TEXT,
  payment_method TEXT NOT NULL DEFAULT 'Bank Transfer',
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'pending')),
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES public.tournament_registrations(id) ON DELETE CASCADE,
  ledger_id TEXT REFERENCES public.finance_ledger(id) ON DELETE SET NULL,
  tournament_id TEXT,
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('initiated', 'processed')),
  processed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Website Control Center (CMS Draft & Published State)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id TEXT PRIMARY KEY,
  draft_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ
);

-- 12. Email & Notification Center Campaigns Log
CREATE TABLE IF NOT EXISTS public.email_campaigns (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL,
  target_group TEXT NOT NULL,
  tournament_id TEXT REFERENCES public.tournaments(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  sent_count INTEGER NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  failed_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  delivery_status TEXT NOT NULL CHECK (
    delivery_status IN ('sent', 'partial', 'stored_smtp_unconfigured', 'failed')
  ),
  recipient_sample JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_summary TEXT,
  sent_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Tournament Results, Winners & Certificates
CREATE TABLE IF NOT EXISTS public.tournament_results (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  registration_id TEXT REFERENCES public.tournament_registrations(id) ON DELETE SET NULL,
  ckc_player_id TEXT,
  player_name TEXT NOT NULL,
  rank_position INTEGER NOT NULL CHECK (rank_position >= 1),
  score_points TEXT,
  cash_prize_inr INTEGER NOT NULL DEFAULT 0 CHECK (cash_prize_inr >= 0),
  award_title TEXT NOT NULL,
  certificate_code TEXT UNIQUE NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_category_rank UNIQUE (tournament_id, category_key, rank_position)
);

-- 14. Email OTP Verifications & Password Resets
CREATE TABLE IF NOT EXISTS public.email_otps (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('register_verify', 'password_reset')),
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  resend_available_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security on all tables in exposed public schema
ALTER TABLE public.player_id_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_income ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_otps ENABLE ROW LEVEL SECURITY;

-- Force RLS and revoke direct Data API table privileges from anon/authenticated
-- (All writes/reads are mediated by the Express API using service_role)
REVOKE ALL ON TABLE public.player_id_sequences FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournament_registrations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.finance_ledger FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_waitlist FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.inquiries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.announcements FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournaments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournament_categories FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.expenses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.finance_income FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.refunds FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.site_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.email_campaigns FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournament_results FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.email_otps FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.player_id_sequences TO service_role;
GRANT ALL ON TABLE public.users TO service_role;
GRANT ALL ON TABLE public.tournament_registrations TO service_role;
GRANT ALL ON TABLE public.finance_ledger TO service_role;
GRANT ALL ON TABLE public.academy_waitlist TO service_role;
GRANT ALL ON TABLE public.inquiries TO service_role;
GRANT ALL ON TABLE public.announcements TO service_role;
GRANT ALL ON TABLE public.audit_logs TO service_role;
GRANT ALL ON TABLE public.tournaments TO service_role;
GRANT ALL ON TABLE public.tournament_categories TO service_role;
GRANT ALL ON TABLE public.expenses TO service_role;
GRANT ALL ON TABLE public.finance_income TO service_role;
GRANT ALL ON TABLE public.refunds TO service_role;
GRANT ALL ON TABLE public.site_settings TO service_role;
GRANT ALL ON TABLE public.email_campaigns TO service_role;
GRANT ALL ON TABLE public.tournament_results TO service_role;
GRANT ALL ON TABLE public.email_otps TO service_role;

-- Explicit service_role-only RLS policies (anon & authenticated remain denied)
DROP POLICY IF EXISTS "service_role_only_player_id_sequences" ON public.player_id_sequences;
CREATE POLICY "service_role_only_player_id_sequences"
  ON public.player_id_sequences FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_users" ON public.users;
CREATE POLICY "service_role_only_users"
  ON public.users FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_tournament_registrations" ON public.tournament_registrations;
CREATE POLICY "service_role_only_tournament_registrations"
  ON public.tournament_registrations FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_finance_ledger" ON public.finance_ledger;
CREATE POLICY "service_role_only_finance_ledger"
  ON public.finance_ledger FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_waitlist" ON public.academy_waitlist;
CREATE POLICY "service_role_only_academy_waitlist"
  ON public.academy_waitlist FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_inquiries" ON public.inquiries;
CREATE POLICY "service_role_only_inquiries"
  ON public.inquiries FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_announcements" ON public.announcements;
CREATE POLICY "service_role_only_announcements"
  ON public.announcements FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_audit_logs" ON public.audit_logs;
CREATE POLICY "service_role_only_audit_logs"
  ON public.audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_tournaments" ON public.tournaments;
CREATE POLICY "service_role_only_tournaments"
  ON public.tournaments FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_tournament_categories" ON public.tournament_categories;
CREATE POLICY "service_role_only_tournament_categories"
  ON public.tournament_categories FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_expenses" ON public.expenses;
CREATE POLICY "service_role_only_expenses"
  ON public.expenses FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_finance_income" ON public.finance_income;
CREATE POLICY "service_role_only_finance_income"
  ON public.finance_income FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_refunds" ON public.refunds;
CREATE POLICY "service_role_only_refunds"
  ON public.refunds FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_site_settings" ON public.site_settings;
CREATE POLICY "service_role_only_site_settings"
  ON public.site_settings FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_email_campaigns" ON public.email_campaigns;
CREATE POLICY "service_role_only_email_campaigns"
  ON public.email_campaigns FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_tournament_results" ON public.tournament_results;
CREATE POLICY "service_role_only_tournament_results"
  ON public.tournament_results FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_email_otps" ON public.email_otps;
CREATE POLICY "service_role_only_email_otps"
  ON public.email_otps FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Explicit Indexes (including all Foreign Key columns & lookup keys)
CREATE INDEX IF NOT EXISTS idx_users_ckc_player_id ON public.users (ckc_player_id);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users (username);
CREATE INDEX IF NOT EXISTS idx_users_aadhaar_hash ON public.users (aadhaar_hash);
CREATE INDEX IF NOT EXISTS idx_registrations_user_id ON public.tournament_registrations (user_id);
CREATE INDEX IF NOT EXISTS idx_registrations_ckc_player_id ON public.tournament_registrations (ckc_player_id);
CREATE INDEX IF NOT EXISTS idx_registrations_order_id ON public.tournament_registrations (order_id);
CREATE INDEX IF NOT EXISTS idx_registrations_email ON public.tournament_registrations (email);
CREATE INDEX IF NOT EXISTS idx_registrations_created_at ON public.tournament_registrations (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_finance_ledger_registration_id ON public.finance_ledger (registration_id);
CREATE INDEX IF NOT EXISTS idx_academy_waitlist_user_id ON public.academy_waitlist (user_id);
CREATE INDEX IF NOT EXISTS idx_inquiries_created_at ON public.inquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by ON public.announcements (created_by);
CREATE INDEX IF NOT EXISTS idx_announcements_created_at ON public.announcements (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id ON public.audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_status ON public.tournaments (status, is_published, is_archived);
CREATE INDEX IF NOT EXISTS idx_tournaments_created_by ON public.tournaments (created_by);
CREATE INDEX IF NOT EXISTS idx_tournament_categories_tid ON public.tournament_categories (tournament_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_expenses_tournament_id ON public.expenses (tournament_id);
CREATE INDEX IF NOT EXISTS idx_expenses_created_by ON public.expenses (created_by);
CREATE INDEX IF NOT EXISTS idx_finance_income_tournament_id ON public.finance_income (tournament_id);
CREATE INDEX IF NOT EXISTS idx_finance_income_created_by ON public.finance_income (created_by);
CREATE INDEX IF NOT EXISTS idx_refunds_registration_id ON public.refunds (registration_id);
CREATE INDEX IF NOT EXISTS idx_refunds_ledger_id ON public.refunds (ledger_id);
CREATE INDEX IF NOT EXISTS idx_refunds_processed_by ON public.refunds (processed_by);
CREATE INDEX IF NOT EXISTS idx_site_settings_updated_by ON public.site_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_site_settings_published_by ON public.site_settings (published_by);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_tournament_id ON public.email_campaigns (tournament_id);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_sent_by ON public.email_campaigns (sent_by);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_created_at ON public.email_campaigns (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tournament_results_tid_cat ON public.tournament_results (tournament_id, category_key, rank_position);
CREATE INDEX IF NOT EXISTS idx_tournament_results_reg_id ON public.tournament_results (registration_id);
CREATE INDEX IF NOT EXISTS idx_tournament_results_created_by ON public.tournament_results (created_by);
CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON public.email_otps (email, purpose, created_at DESC);

-- 18. Academy Courses, Batches (with Live RTMP Stream), Enrollments & Attendance
CREATE TABLE IF NOT EXISTS public.academy_courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'Beginner',
  description TEXT NOT NULL DEFAULT '',
  duration_weeks INTEGER NOT NULL DEFAULT 4,
  sessions_count INTEGER NOT NULL DEFAULT 12,
  fee_inr INTEGER NOT NULL DEFAULT 0,
  mrp_inr INTEGER,
  banner_url TEXT,
  expiry_date TEXT,
  coach_name TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.academy_courses ADD COLUMN IF NOT EXISTS mrp_inr INTEGER;
ALTER TABLE public.academy_courses ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE public.academy_courses ADD COLUMN IF NOT EXISTS expiry_date TEXT;
ALTER TABLE public.academy_courses ADD COLUMN IF NOT EXISTS coach_name TEXT;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS show_on_website BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS lichess_username TEXT;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS lichess_id TEXT;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS lichess_url TEXT;

CREATE TABLE IF NOT EXISTS public.academy_batches (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  coach_name TEXT NOT NULL,
  coach_email TEXT,
  coach_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  schedule_text TEXT NOT NULL DEFAULT 'Mon / Wed / Fri • 6:00 PM IST',
  start_date TEXT,
  end_date TEXT,
  max_seats INTEGER NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'active',
  rtmp_ingest_url TEXT,
  rtmp_stream_key TEXT,
  playback_url TEXT,
  live_status TEXT NOT NULL DEFAULT 'offline',
  live_topic TEXT,
  live_notes TEXT,
  live_started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_enrollments (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.academy_batches(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  ckc_player_id TEXT,
  student_name TEXT NOT NULL,
  student_email TEXT NOT NULL,
  student_phone TEXT,
  enrollment_status TEXT NOT NULL DEFAULT 'active',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_attendance (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.academy_batches(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL,
  session_topic TEXT,
  status TEXT NOT NULL DEFAULT 'present',
  notes TEXT,
  marked_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.academy_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_attendance ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.academy_courses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_enrollments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_attendance FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.academy_courses TO service_role;
GRANT ALL ON TABLE public.academy_batches TO service_role;
GRANT ALL ON TABLE public.academy_enrollments TO service_role;
GRANT ALL ON TABLE public.academy_attendance TO service_role;

DROP POLICY IF EXISTS "service_role_only_academy_courses" ON public.academy_courses;
CREATE POLICY "service_role_only_academy_courses"
  ON public.academy_courses FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_batches" ON public.academy_batches;
CREATE POLICY "service_role_only_academy_batches"
  ON public.academy_batches FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_enrollments" ON public.academy_enrollments;
CREATE POLICY "service_role_only_academy_enrollments"
  ON public.academy_enrollments FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_attendance" ON public.academy_attendance;
CREATE POLICY "service_role_only_academy_attendance"
  ON public.academy_attendance FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_academy_batches_course ON public.academy_batches (course_id);
CREATE INDEX IF NOT EXISTS idx_academy_enrollments_batch ON public.academy_enrollments (batch_id);
CREATE INDEX IF NOT EXISTS idx_academy_enrollments_email ON public.academy_enrollments (student_email);
CREATE INDEX IF NOT EXISTS idx_academy_attendance_batch ON public.academy_attendance (batch_id, session_date DESC);

-- 19. Academy Curriculum (Modules, Lessons, Progress) & Homework (Assignments, Submissions)
CREATE TABLE IF NOT EXISTS public.academy_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_lessons (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES public.academy_modules(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  lesson_type TEXT NOT NULL DEFAULT 'video',
  objective TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  video_url TEXT,
  pgn_text TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_lesson_progress (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES public.academy_lessons(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'completed',
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (enrollment_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS public.academy_assignments (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.academy_batches(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  pgn_or_puzzle TEXT,
  due_date TEXT,
  max_marks INTEGER NOT NULL DEFAULT 10,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.academy_assignments(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  student_email TEXT NOT NULL,
  submission_text TEXT NOT NULL DEFAULT '',
  pgn_text TEXT,
  marks_awarded INTEGER,
  coach_feedback TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  graded_at TIMESTAMPTZ
);

ALTER TABLE public.academy_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.academy_modules FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_lessons FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_lesson_progress FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_assignments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_submissions FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.academy_modules TO service_role;
GRANT ALL ON TABLE public.academy_lessons TO service_role;
GRANT ALL ON TABLE public.academy_lesson_progress TO service_role;
GRANT ALL ON TABLE public.academy_assignments TO service_role;
GRANT ALL ON TABLE public.academy_submissions TO service_role;

DROP POLICY IF EXISTS "service_role_only_academy_modules" ON public.academy_modules;
CREATE POLICY "service_role_only_academy_modules" ON public.academy_modules FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_lessons" ON public.academy_lessons;
CREATE POLICY "service_role_only_academy_lessons" ON public.academy_lessons FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_lesson_progress" ON public.academy_lesson_progress;
CREATE POLICY "service_role_only_academy_lesson_progress" ON public.academy_lesson_progress FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_assignments" ON public.academy_assignments;
CREATE POLICY "service_role_only_academy_assignments" ON public.academy_assignments FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_submissions" ON public.academy_submissions;
CREATE POLICY "service_role_only_academy_submissions" ON public.academy_submissions FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 20. Academy Phase 2: Puzzles, Study Library, Quizzes/Exams, Coupons, Certificates & Reviews
CREATE TABLE IF NOT EXISTS public.academy_puzzles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  motif TEXT NOT NULL DEFAULT 'fork',
  fen TEXT NOT NULL,
  solution_move TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 10,
  hint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_puzzle_attempts (
  id TEXT PRIMARY KEY,
  puzzle_id TEXT NOT NULL REFERENCES public.academy_puzzles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ckc_player_id TEXT,
  solved BOOLEAN NOT NULL DEFAULT FALSE,
  points_earned INTEGER NOT NULL DEFAULT 0,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_library (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES public.academy_courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  resource_type TEXT NOT NULL DEFAULT 'pdf',
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_quizzes (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_final_exam BOOLEAN NOT NULL DEFAULT FALSE,
  passing_pct INTEGER NOT NULL DEFAULT 60,
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES public.academy_quizzes(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  score_pct INTEGER NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  answers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value INTEGER NOT NULL DEFAULT 10,
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_certificates (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  ckc_player_id TEXT,
  student_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  certificate_code TEXT UNIQUE NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.academy_reviews (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.academy_puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_puzzle_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.academy_puzzles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_puzzle_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_library FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_quizzes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_quiz_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_coupons FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_certificates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_reviews FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.academy_puzzles TO service_role;
GRANT ALL ON TABLE public.academy_puzzle_attempts TO service_role;
GRANT ALL ON TABLE public.academy_library TO service_role;
GRANT ALL ON TABLE public.academy_quizzes TO service_role;
GRANT ALL ON TABLE public.academy_quiz_attempts TO service_role;
GRANT ALL ON TABLE public.academy_coupons TO service_role;
GRANT ALL ON TABLE public.academy_certificates TO service_role;
GRANT ALL ON TABLE public.academy_reviews TO service_role;

DROP POLICY IF EXISTS "service_role_only_academy_puzzles" ON public.academy_puzzles;
CREATE POLICY "service_role_only_academy_puzzles" ON public.academy_puzzles FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_puzzle_attempts" ON public.academy_puzzle_attempts;
CREATE POLICY "service_role_only_academy_puzzle_attempts" ON public.academy_puzzle_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_library" ON public.academy_library;
CREATE POLICY "service_role_only_academy_library" ON public.academy_library FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_quizzes" ON public.academy_quizzes;
CREATE POLICY "service_role_only_academy_quizzes" ON public.academy_quizzes FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_quiz_attempts" ON public.academy_quiz_attempts;
CREATE POLICY "service_role_only_academy_quiz_attempts" ON public.academy_quiz_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_coupons" ON public.academy_coupons;
CREATE POLICY "service_role_only_academy_coupons" ON public.academy_coupons FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_certificates" ON public.academy_certificates;
CREATE POLICY "service_role_only_academy_certificates" ON public.academy_certificates FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_academy_reviews" ON public.academy_reviews;
CREATE POLICY "service_role_only_academy_reviews" ON public.academy_reviews FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- TOURNAMENT PHASE 2: ROUNDS, PAIRINGS & LIVE STANDINGS
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.tournament_rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  format TEXT NOT NULL DEFAULT 'swiss' CHECK (format IN ('swiss', 'round_robin', 'knockout')),
  status TEXT NOT NULL DEFAULT 'paired' CHECK (status IN ('paired', 'in_progress', 'completed')),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_cat_round UNIQUE (tournament_id, category_key, round_number)
);

CREATE INDEX IF NOT EXISTS idx_tournament_rounds_tour ON public.tournament_rounds(tournament_id, category_key, round_number);

CREATE TABLE IF NOT EXISTS public.tournament_pairings (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  board_number INTEGER NOT NULL CHECK (board_number >= 1),
  white_registration_id TEXT REFERENCES public.tournament_registrations(id) ON DELETE SET NULL,
  white_player_name TEXT NOT NULL,
  white_ckc_id TEXT,
  black_registration_id TEXT REFERENCES public.tournament_registrations(id) ON DELETE SET NULL,
  black_player_name TEXT,
  black_ckc_id TEXT,
  is_bye BOOLEAN NOT NULL DEFAULT FALSE,
  result TEXT NOT NULL DEFAULT 'pending' CHECK (result IN ('pending', '1-0', '0-1', '0.5-0.5', '1-0F', '0-1F', 'bye')),
  white_points DOUBLE PRECISION NOT NULL DEFAULT 0,
  black_points DOUBLE PRECISION NOT NULL DEFAULT 0,
  pgn_text TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tournament_pairings_round ON public.tournament_pairings(round_id, board_number);
CREATE INDEX IF NOT EXISTS idx_tournament_pairings_tour ON public.tournament_pairings(tournament_id, category_key, round_number);

ALTER TABLE public.tournament_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_pairings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tournament_rounds FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournament_pairings FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.tournament_rounds TO service_role;
GRANT ALL ON TABLE public.tournament_pairings TO service_role;

DROP POLICY IF EXISTS "service_role_only_tournament_rounds" ON public.tournament_rounds;
CREATE POLICY "service_role_only_tournament_rounds" ON public.tournament_rounds FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_only_tournament_pairings" ON public.tournament_pairings;
CREATE POLICY "service_role_only_tournament_pairings" ON public.tournament_pairings FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- TOURNAMENT PHASE 3: ARBITER INCIDENTS, PROTESTS & TOURNAMENT COUPONS
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.tournament_incidents (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT,
  round_number INTEGER,
  board_number INTEGER,
  incident_type TEXT NOT NULL DEFAULT 'protest' CHECK (incident_type IN ('protest', 'fair_play', 'clock_dispute', 'late_arrival', 'withdrawal', 'equipment')),
  player_name TEXT,
  ckc_player_id TEXT,
  description TEXT NOT NULL,
  resolution TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed')),
  reported_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tournament_incidents_tour ON public.tournament_incidents(tournament_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.tournament_coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  tournament_id TEXT REFERENCES public.tournaments(id) ON DELETE CASCADE,
  discount_pct INTEGER NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
  discount_inr INTEGER NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tournament_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_coupons ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tournament_incidents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tournament_coupons FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.tournament_incidents TO service_role;
GRANT ALL ON TABLE public.tournament_coupons TO service_role;

DROP POLICY IF EXISTS "service_role_only_tournament_incidents" ON public.tournament_incidents;
CREATE POLICY "service_role_only_tournament_incidents" ON public.tournament_incidents FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_only_tournament_coupons" ON public.tournament_coupons;
CREATE POLICY "service_role_only_tournament_coupons" ON public.tournament_coupons FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MOBILE APPLICATION RELEASE MANAGEMENT (REQUIRES APPROVAL BEFORE MIGRATING)
-- ─────────────────────────────────────────────────────────────────────────────
-- See canonical migration: supabase/migrations/20261203_app_releases.sql
CREATE TABLE IF NOT EXISTS public.app_releases (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  distribution_channel TEXT NOT NULL CHECK (distribution_channel IN ('production', 'preview', 'development')),
  app_version TEXT NOT NULL,
  native_version_code INTEGER NOT NULL CHECK (native_version_code >= 1),
  runtime_version TEXT NOT NULL,
  ota_update_id TEXT,
  update_type TEXT NOT NULL CHECK (update_type IN ('ota', 'apk', 'play_store', 'hybrid')),
  release_notes TEXT NOT NULL DEFAULT '',
  apk_download_url TEXT CHECK (apk_download_url IS NULL OR apk_download_url ~ '^https://'),
  apk_checksum_sha256 TEXT,
  download_size_bytes BIGINT CHECK (download_size_bytes IS NULL OR download_size_bytes >= 0),
  min_supported_version TEXT NOT NULL DEFAULT '1.0.0',
  min_supported_version_code INTEGER NOT NULL DEFAULT 1 CHECK (min_supported_version_code >= 1),
  is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT,
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'preview', 'published', 'withdrawn', 'rolled_back')),
  rollout_percentage INTEGER NOT NULL DEFAULT 100 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
  verified_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  published_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_releases_lookup
  ON public.app_releases (platform, distribution_channel, publication_status, native_version_code DESC, published_at DESC);

CREATE TABLE IF NOT EXISTS public.app_update_events (
  id TEXT PRIMARY KEY,
  release_id TEXT REFERENCES public.app_releases(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  distribution_channel TEXT NOT NULL,
  installed_version TEXT NOT NULL,
  installed_version_code INTEGER NOT NULL,
  runtime_version TEXT,
  ota_update_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('check', 'prompt_shown', 'download_started', 'install_launched', 'ota_applied', 'dismissed', 'error')),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_update_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_releases FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.app_update_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.app_releases TO service_role;
GRANT ALL ON TABLE public.app_update_events TO service_role;
DROP POLICY IF EXISTS "service_role_only_app_releases" ON public.app_releases;
CREATE POLICY "service_role_only_app_releases" ON public.app_releases FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_only_app_update_events" ON public.app_update_events;
CREATE POLICY "service_role_only_app_update_events" ON public.app_update_events FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MAJOR UPDATE EXTENSION TABLES (2026-12-04):
-- Push Notifications, Arbiter Control Centre, Smart Seating & Table QR, CKC Team Connect
-- IMPORTANT: Run standalone idempotent migration `supabase/migrations/20261204_major_update.sql`
-- in Supabase SQL Editor (do NOT re-run this full schema.sql snapshot).
-- ─────────────────────────────────────────────────────────────────────────────

NOTIFY pgrst, 'reload schema';
