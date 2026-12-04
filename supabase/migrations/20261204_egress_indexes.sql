-- Performance & Egress Optimization Indexes (Safe, Idempotent)
-- Ensures hot portal, registration, and academy queries use index scans instead of sequential scans.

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
  IF to_regclass('public.academy_attendance') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_academy_attendance_enr_date
      ON public.academy_attendance (enrollment_id, session_date DESC);
  END IF;
  IF to_regclass('public.academy_lesson_progress') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_academy_lesson_prog_enr
      ON public.academy_lesson_progress (enrollment_id, status);
  END IF;
  IF to_regclass('public.academy_puzzle_attempts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_academy_puzzle_attempts_user
      ON public.academy_puzzle_attempts (user_id, created_at DESC);
  END IF;
END $$;
