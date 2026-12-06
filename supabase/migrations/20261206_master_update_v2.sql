-- Chess Knight Club Master System Update v2 Migration
-- Backward-compatible schema additions for Prospectus PDFs, Verification Status, and Season 2

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS prospectus_path TEXT,
  ADD COLUMN IF NOT EXISTS prospectus_file_name TEXT,
  ADD COLUMN IF NOT EXISTS prospectus_size_bytes INTEGER,
  ADD COLUMN IF NOT EXISTS prospectus_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS prospectus_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.tournament_registrations
  ADD COLUMN IF NOT EXISTS receipt_number TEXT,
  ADD COLUMN IF NOT EXISTS pass_revoked BOOLEAN NOT NULL DEFAULT false;

-- Update Mind Masters Open Season 2 official venue & schedule details
UPDATE public.tournaments
SET
  venue = 'A.K. College, Shikohabad — Multi Purpose Hall',
  organizer = 'Chess Knight Club (District Level • Affiliated to FDCSA)',
  start_date_label = '3rd – 7th January 2027 (IST)',
  format_summary = '5-Day District Level Championship (FDCSA) • 3 Jan: U19, 4 Jan: U15, 5 Jan: U13, 6 Jan: Open, 7 Jan: Prize Distribution Ceremony',
  prize_pool_inr = 17500,
  prize_summary_note = 'Total Prize Pool: ₹17,500 (Under-19 ₹3,000 + Under-15 ₹3,000 + Under-13 ₹3,000 + Open Category ₹8,500).',
  updated_at = NOW()
WHERE id = 'mind-masters-open-s2';
