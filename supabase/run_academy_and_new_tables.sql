-- Run this script in Supabase Dashboard -> SQL Editor for project ghplyqodvgvpvxqanerw
-- It safely adds Team photo columns, all Academy tables, Tournament Phase 2-3 tables, RLS policies, and reloads PostgREST schema cache.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS show_on_website BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS lichess_username TEXT;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS lichess_id TEXT;
ALTER TABLE public.tournaments ADD COLUMN IF NOT EXISTS lichess_url TEXT;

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

CREATE TABLE IF NOT EXISTS public.academy_batches (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  coach_name TEXT NOT NULL,
  coach_email TEXT,
  coach_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  schedule_text TEXT NOT NULL DEFAULT '',
  max_seats INTEGER NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'active',
  rtmp_ingest_url TEXT DEFAULT 'rtmp://live.chessknightclub.in/live',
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
  fee_paid_inr INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'paid',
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
  marked_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_lessons (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES public.academy_modules(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  lesson_type TEXT NOT NULL DEFAULT 'video',
  objective TEXT DEFAULT '',
  content_text TEXT DEFAULT '',
  video_url TEXT,
  pgn_text TEXT,
  duration_minutes INTEGER DEFAULT 30,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_lesson_progress (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES public.academy_lessons(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  completed BOOLEAN NOT NULL DEFAULT TRUE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lesson_id, enrollment_id)
);

CREATE TABLE IF NOT EXISTS public.academy_assignments (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.academy_batches(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  pgn_prompt TEXT,
  due_date TEXT,
  max_marks INTEGER NOT NULL DEFAULT 10,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.academy_assignments(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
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

CREATE TABLE IF NOT EXISTS public.academy_puzzles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  motif TEXT NOT NULL DEFAULT 'fork',
  difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  fen TEXT NOT NULL,
  solution_move TEXT NOT NULL,
  hint TEXT,
  points INTEGER NOT NULL DEFAULT 10,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_puzzle_attempts (
  id TEXT PRIMARY KEY,
  puzzle_id TEXT NOT NULL REFERENCES public.academy_puzzles(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  solved BOOLEAN NOT NULL DEFAULT TRUE,
  points_earned INTEGER NOT NULL DEFAULT 10,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (puzzle_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.academy_library (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES public.academy_courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  resource_type TEXT NOT NULL DEFAULT 'pdf',
  url TEXT NOT NULL,
  description TEXT DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_quizzes (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_final_exam BOOLEAN NOT NULL DEFAULT FALSE,
  pass_percentage INTEGER NOT NULL DEFAULT 60,
  questions_json TEXT NOT NULL DEFAULT '[]',
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES public.academy_quizzes(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  score_pct INTEGER NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value INTEGER NOT NULL DEFAULT 10,
  max_uses INTEGER DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.academy_certificates (
  id TEXT PRIMARY KEY,
  certificate_code TEXT UNIQUE NOT NULL,
  enrollment_id TEXT NOT NULL REFERENCES public.academy_enrollments(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  ckc_player_id TEXT,
  course_title TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.academy_reviews (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.academy_courses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

ALTER TABLE public.academy_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_puzzle_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_pairings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_coupons ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.academy_courses, public.academy_batches, public.academy_enrollments, public.academy_attendance, public.academy_modules, public.academy_lessons, public.academy_lesson_progress, public.academy_assignments, public.academy_submissions, public.academy_puzzles, public.academy_puzzle_attempts, public.academy_library, public.academy_quizzes, public.academy_quiz_attempts, public.academy_coupons, public.academy_certificates, public.academy_reviews, public.tournament_rounds, public.tournament_pairings, public.tournament_incidents, public.tournament_coupons TO service_role;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'academy_courses','academy_batches','academy_enrollments','academy_attendance',
    'academy_modules','academy_lessons','academy_lesson_progress','academy_assignments',
    'academy_submissions','academy_puzzles','academy_puzzle_attempts','academy_library',
    'academy_quizzes','academy_quiz_attempts','academy_coupons','academy_certificates',
    'academy_reviews','tournament_rounds','tournament_pairings','tournament_incidents','tournament_coupons'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "service_role_only_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_only_%s" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
