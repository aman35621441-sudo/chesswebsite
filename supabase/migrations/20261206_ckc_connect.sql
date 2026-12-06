-- CKC Connect — Complete Internal Communication System Migration
-- Non-destructive, additive-only migration preserving all existing production data.

CREATE TABLE IF NOT EXISTS public.connect_conversations (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('dm', 'group', 'announcement')),
  title TEXT,
  description TEXT,
  avatar_url TEXT,
  department TEXT,
  dm_pair_key TEXT UNIQUE,
  admin_only_post BOOLEAN NOT NULL DEFAULT FALSE,
  is_official BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connect_conversations_last_msg
  ON public.connect_conversations (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS public.connect_conversation_members (
  conversation_id TEXT NOT NULL REFERENCES public.connect_conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_connect_members_user
  ON public.connect_conversation_members (user_id, conversation_id);

CREATE TABLE IF NOT EXISTS public.connect_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.connect_conversations(id) ON DELETE CASCADE,
  sender_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (
    message_type IN ('text', 'image', 'video', 'document', 'voice_note', 'record_share', 'announcement', 'call_event')
  ),
  body_text TEXT NOT NULL DEFAULT '',
  reply_to_id TEXT,
  forwarded_from_id TEXT,
  attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  record_ref_json JSONB,
  reactions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  mentions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_for_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  client_msg_id TEXT,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connect_messages_conv_created
  ON public.connect_messages (conversation_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_connect_messages_dedup
  ON public.connect_messages (sender_user_id, client_msg_id)
  WHERE client_msg_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.connect_message_receipts (
  message_id TEXT NOT NULL REFERENCES public.connect_messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.connect_starred_messages (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL REFERENCES public.connect_messages(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, message_id)
);

CREATE TABLE IF NOT EXISTS public.connect_conversation_preferences (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES public.connect_conversations(id) ON DELETE CASCADE,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  draft_text TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, conversation_id)
);

CREATE TABLE IF NOT EXISTS public.connect_call_sessions (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES public.connect_conversations(id) ON DELETE SET NULL,
  caller_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  caller_name TEXT NOT NULL,
  call_type TEXT NOT NULL CHECK (call_type IN ('audio', 'video')),
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (
    status IN ('initiated', 'connecting', 'ringing', 'accepted', 'connected', 'reconnecting', 'busy', 'declined', 'cancelled', 'missed', 'failed', 'ended')
  ),
  ice_servers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  participants_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  timeout_at TIMESTAMPTZ,
  duration_sec INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_connect_calls_status_started
  ON public.connect_call_sessions (status, started_at DESC);

CREATE TABLE IF NOT EXISTS public.connect_call_signals (
  id BIGSERIAL PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES public.connect_call_sessions(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice', 'ringing_ack', 'state')),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connect_call_signals_lookup
  ON public.connect_call_signals (call_id, id ASC);

CREATE TABLE IF NOT EXISTS public.connect_call_history (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES public.connect_call_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  peer_user_id TEXT,
  peer_name TEXT NOT NULL,
  conversation_id TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
  call_type TEXT NOT NULL CHECK (call_type IN ('audio', 'video')),
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  hidden_by_user BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connect_call_history_user
  ON public.connect_call_history (user_id, hidden_by_user, created_at DESC);

CREATE TABLE IF NOT EXISTS public.connect_user_presence (
  user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  show_online_status BOOLEAN NOT NULL DEFAULT TRUE,
  show_last_seen BOOLEAN NOT NULL DEFAULT TRUE,
  show_read_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.connect_device_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  device_token TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'android',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, device_token)
);

CREATE TABLE IF NOT EXISTS public.connect_ringtone_preferences (
  user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  voice_ringtone TEXT NOT NULL DEFAULT 'ckc_royal_chime',
  video_ringtone TEXT NOT NULL DEFAULT 'ckc_grand_fanfare',
  message_sound TEXT NOT NULL DEFAULT 'ckc_subtle_tap',
  group_sound TEXT NOT NULL DEFAULT 'ckc_group_bell',
  vibrate BOOLEAN NOT NULL DEFAULT TRUE,
  silent_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.connect_security_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Official CKC Connect Groups idempotently
INSERT INTO public.connect_conversations (id, type, title, description, department, admin_only_post, is_official)
VALUES
  ('grp_ckc_official_team', 'group', 'CKC Official Team', 'All active Chess Knight Club administrators and staff.', 'General', FALSE, TRUE),
  ('grp_tournament_ops', 'group', 'Tournament Operations', 'Live tournament floor coordination and logistics.', 'Operations', FALSE, TRUE),
  ('grp_finance', 'group', 'Finance Department', 'Razorpay reconciliation, receipts, refunds, and vouchers.', 'Finance', FALSE, TRUE),
  ('grp_marketing', 'group', 'Creative and Marketing', 'Banners, announcements, media, and social outreach.', 'Marketing', FALSE, TRUE),
  ('grp_arbiter_team', 'group', 'Arbiter Team', 'Pairings, seating plans, fair-play, and round results.', 'Arbiters', FALSE, TRUE),
  ('grp_academy', 'group', 'Academy Department', 'Coaches, schedules, curriculum, and student progress.', 'Academy', FALSE, TRUE),
  ('grp_announcements', 'announcement', 'Official Announcements', 'Mandatory instructions, duty rosters, and notices.', 'Administration', TRUE, TRUE),
  ('grp_management', 'group', 'Management Team', 'Leadership and department heads coordination.', 'Management', FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;
