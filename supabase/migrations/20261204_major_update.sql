-- Chess Knight Club (CKC) — Major Update Database Migration (2026-12-04)
-- NOTE: Requires founder review & approval before executing in production Supabase SQL Editor.
-- Idempotent & backward-compatible: safe to re-run without "policy already exists" errors.

-- 1. Tournament Registrations: allow offline payment modes, 0-fee waivers, and offline verification receipt fields
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.tournament_registrations'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%preferred_gateway%'
        OR pg_get_constraintdef(oid) ILIKE '%entry_fee_inr%'
        OR pg_get_constraintdef(oid) ILIKE '%payment_status%'
        OR pg_get_constraintdef(oid) ILIKE '%registration_status%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.tournament_registrations DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.tournament_registrations
  ADD CONSTRAINT chk_tr_preferred_gateway
    CHECK (preferred_gateway IN ('offline', 'venue', 'cash', 'upi', 'bank_transfer', 'pending', 'razorpay', 'cashfree', 'phonepe', 'payu')),
  ADD CONSTRAINT chk_tr_entry_fee_non_negative
    CHECK (entry_fee_inr >= 0),
  ADD CONSTRAINT chk_tr_payment_status
    CHECK (payment_status IN ('unpaid', 'pending_payment', 'under_verification', 'paid_verified', 'failed', 'cancelled', 'refunded')),
  ADD CONSTRAINT chk_tr_registration_status
    CHECK (registration_status IN ('submitted', 'pending', 'pending_payment', 'pending_verification', 'approved', 'checked_in', 'rejected', 'cancelled', 'waitlisted'));

ALTER TABLE public.tournament_registrations
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS transaction_ref TEXT,
  ADD COLUMN IF NOT EXISTS payment_date TEXT,
  ADD COLUMN IF NOT EXISTS receipt_note TEXT,
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS is_checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_tr_tournament_category_email
  ON public.tournament_registrations (tournament_id, category_id, lower(email));

-- 2. Custom Push Notification Infrastructure
CREATE TABLE IF NOT EXISTS public.device_push_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  device_name TEXT,
  app_version TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, push_token)
);

CREATE INDEX IF NOT EXISTS idx_device_push_tokens_active
  ON public.device_push_tokens (user_id, is_active, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS public.push_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  image_url TEXT,
  category TEXT NOT NULL DEFAULT 'general_announcement',
  target_segment TEXT NOT NULL,
  target_params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  destination_screen TEXT,
  deep_link TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  targeted_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES public.push_campaigns(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  image_url TEXT,
  category TEXT NOT NULL DEFAULT 'general_announcement',
  destination_screen TEXT,
  deep_link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sent', 'failed', 'no_token', 'inbox_only')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_notifications_user_unread
  ON public.app_notifications (user_id, is_read, created_at DESC);

-- 3. Arbiter Control Centre & Smart Seating Plan / Table QR
ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pairing_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT;

ALTER TABLE public.tournament_pairings
  ADD COLUMN IF NOT EXISTS table_id TEXT,
  ADD COLUMN IF NOT EXISTS table_code TEXT,
  ADD COLUMN IF NOT EXISTS table_number INTEGER,
  ADD COLUMN IF NOT EXISTS table_zone TEXT,
  ADD COLUMN IF NOT EXISTS result_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.tournament_rules_config (
  tournament_id TEXT PRIMARY KEY REFERENCES public.tournaments(id) ON DELETE CASCADE,
  pairing_format TEXT NOT NULL DEFAULT 'swiss' CHECK (pairing_format IN ('swiss', 'round_robin', 'knockout')),
  total_rounds INTEGER NOT NULL DEFAULT 5 CHECK (total_rounds >= 1 AND total_rounds <= 20),
  tiebreak_order_json JSONB NOT NULL DEFAULT '["buchholz", "buchholz_cut1", "sonneborn_berger", "wins", "black_games"]'::jsonb,
  bye_points NUMERIC NOT NULL DEFAULT 1.0,
  forfeit_points NUMERIC NOT NULL DEFAULT 1.0,
  late_entry_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  rules_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tournament_finalizations (
  tournament_id TEXT PRIMARY KEY REFERENCES public.tournaments(id) ON DELETE CASCADE,
  is_finalized BOOLEAN NOT NULL DEFAULT FALSE,
  certificates_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  finalized_at TIMESTAMPTZ,
  finalized_by TEXT,
  checklist_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tournament_tables (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  table_number INTEGER NOT NULL CHECK (table_number >= 1),
  table_code TEXT NOT NULL,
  display_label TEXT NOT NULL,
  hall_zone TEXT NOT NULL DEFAULT 'Main Playing Hall',
  board_capacity INTEGER NOT NULL DEFAULT 1 CHECK (board_capacity >= 1),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'assigned', 'in_progress', 'completed', 'unavailable', 'maintenance')),
  qr_token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_id, table_number),
  UNIQUE (tournament_id, table_code)
);

CREATE TABLE IF NOT EXISTS public.round_table_assignments (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  round_id TEXT NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  pairing_id TEXT NOT NULL UNIQUE REFERENCES public.tournament_pairings(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES public.tournament_tables(id) ON DELETE CASCADE,
  table_code TEXT NOT NULL,
  white_registration_id TEXT,
  black_registration_id TEXT,
  white_present BOOLEAN NOT NULL DEFAULT FALSE,
  black_present BOOLEAN NOT NULL DEFAULT FALSE,
  match_status TEXT NOT NULL DEFAULT 'awaiting_players' CHECK (match_status IN ('awaiting_players', 'one_present', 'both_present', 'in_progress', 'issue_flagged', 'result_recorded', 'completed')),
  assigned_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (round_id, table_id)
);

CREATE INDEX IF NOT EXISTS idx_rta_round_lookup
  ON public.round_table_assignments (tournament_id, round_id, table_id);

CREATE TABLE IF NOT EXISTS public.seating_verifications (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  pairing_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  table_code TEXT NOT NULL,
  side_verified TEXT NOT NULL CHECK (side_verified IN ('white', 'black', 'both', 'issue', 'result')),
  player_registration_id TEXT,
  verified_by TEXT,
  verified_by_email TEXT,
  issue_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.arbiter_assignments (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  staff_email TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  arbiter_role TEXT NOT NULL DEFAULT 'sector_arbiter' CHECK (arbiter_role IN ('chief_arbiter', 'deputy_chief_arbiter', 'sector_arbiter', 'floor_official')),
  category_key TEXT,
  round_number INTEGER,
  board_from INTEGER,
  board_to INTEGER,
  assigned_by TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.result_correction_logs (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  pairing_id TEXT NOT NULL,
  previous_result TEXT,
  new_result TEXT NOT NULL,
  reason TEXT NOT NULL,
  changed_by TEXT,
  changed_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CKC Team Connect (Staff-Only Private Persistent Chat & Calling)
CREATE TABLE IF NOT EXISTS public.staff_chat_messages (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL DEFAULT 'ckc-staff-official',
  sender_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  sender_designation TEXT,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'document', 'voice_note', 'system', 'call_event')),
  body_text TEXT NOT NULL DEFAULT '',
  reply_to_id TEXT,
  reply_preview_json JSONB,
  attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  reactions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  mentions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_chat_channel_time
  ON public.staff_chat_messages (channel_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.staff_chat_reads (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL DEFAULT 'ckc-staff-official',
  last_read_message_id TEXT,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (user_id, channel_id)
);

CREATE TABLE IF NOT EXISTS public.staff_call_sessions (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL DEFAULT 'ckc-staff-official',
  room_name TEXT NOT NULL,
  call_type TEXT NOT NULL CHECK (call_type IN ('audio', 'video')),
  provider TEXT NOT NULL DEFAULT 'livekit',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('ringing', 'active', 'ended', 'missed')),
  started_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  started_by_name TEXT,
  participants_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  ended_by TEXT
);

-- 5. Strict service_role-only RLS across every new table (idempotent)
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'device_push_tokens',
    'push_campaigns',
    'app_notifications',
    'tournament_rules_config',
    'tournament_finalizations',
    'tournament_tables',
    'round_table_assignments',
    'seating_verifications',
    'arbiter_assignments',
    'result_correction_logs',
    'staff_chat_messages',
    'staff_chat_reads',
    'staff_call_sessions'
  ];
BEGIN
  FOREACH t IN ARRAY tbls
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'service_role_only_' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      'service_role_only_' || t,
      t
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
