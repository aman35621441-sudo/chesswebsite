-- Chess Knight Club (CKC) — Application Release & Update Management Schema
-- NOTE: Requires founder approval before applying to production Supabase (ghplyqodvgvpvxqanerw).
-- Safe, backward-compatible migration: introduces public.app_releases and public.app_update_events.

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

CREATE INDEX IF NOT EXISTS idx_app_update_events_release
  ON public.app_update_events (release_id, event_type, created_at DESC);

-- Harden RLS strictly matching CKC's Worker-proxy architecture:
-- Clients never query tables directly with anon/authenticated keys; Worker reads safe public fields and writes via service_role.
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_update_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.app_releases FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.app_update_events FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.app_releases TO service_role;
GRANT ALL ON TABLE public.app_update_events TO service_role;

DROP POLICY IF EXISTS "service_role_only_app_releases" ON public.app_releases;
CREATE POLICY "service_role_only_app_releases"
  ON public.app_releases FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_only_app_update_events" ON public.app_update_events;
CREATE POLICY "service_role_only_app_update_events"
  ON public.app_update_events FOR ALL TO service_role
  USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
