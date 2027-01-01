-- QUALEXA CORE — protection des tentatives d'authentification serveur.
-- Les sessions restent stockées dans user_sessions ; aucun mot de passe en clair.
CREATE TABLE IF NOT EXISTS public.core_auth_login_attempts (
  key_hash CHAR(64) PRIMARY KEY,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_core_auth_login_attempts_updated
  ON public.core_auth_login_attempts(updated_at);
REVOKE ALL ON public.core_auth_login_attempts FROM PUBLIC;
