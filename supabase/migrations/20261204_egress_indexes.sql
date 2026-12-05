-- Performance & Egress Optimization Indexes (Safe, Idempotent, Column-Checked)
-- Ensures hot portal, registration, and academy queries use index scans without failing on older table schemas.

CREATE INDEX IF NOT EXISTS idx_registrations_user_created
  ON public.tournament_registrations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_registrations_email_created
  ON public.tournament_registrations (lower(email), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_registrations_tid_cat_status
  ON public.tournament_registrations (tournament_id, category_id, payment_status, registration_status);

CREATE INDEX IF NOT EXISTS idx_users_role_created
  ON public.users (role, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tournaments_status_start
  ON public.tournaments (status, start_date_iso ASC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'academy_attendance' AND column_name = 'enrollment_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'academy_attendance' AND column_name = 'session_date'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_academy_attendance_enr_date
      ON public.academy_attendance (enrollment_id, session_date DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'academy_lesson_progress' AND column_name = 'enrollment_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_academy_lesson_prog_enr
      ON public.academy_lesson_progress (enrollment_id);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'academy_puzzle_attempts' AND column_name = 'user_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_academy_puzzle_attempts_user
      ON public.academy_puzzle_attempts (user_id);
  END IF;
END $$;
