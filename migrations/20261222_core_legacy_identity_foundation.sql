-- QUALEXA CORE — fondation additive compatible avec l'identité historique Q-LOGBOOK
-- Cible : Neon Local-dev uniquement. Les tables users/companies/structures existantes
-- restent les référentiels canoniques ; aucune seconde table de comptes/organisations.
-- Migration idempotente : aucune suppression ni réécriture de données historiques.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
  ON public.users (LOWER(email)) WHERE email IS NOT NULL AND BTRIM(email) <> '';

CREATE TABLE IF NOT EXISTS public.core_role_catalog (
  code VARCHAR(80) PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  assignable BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.core_role_catalog(code,label,assignable) VALUES
 ('collaborator','Collaborateur',TRUE),
 ('structure_verifier','Vérificateur structure',TRUE),
 ('structure_moderator','Modérateur structure',TRUE),
 ('quality_assurance','Assurance qualité',TRUE),
 ('devi_investigator','Investigateur déviation',TRUE),
 ('devi_lead_investigator','Investigateur principal déviation',TRUE)
ON CONFLICT(code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.core_user_roles (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role_code VARCHAR(80) NOT NULL REFERENCES public.core_role_catalog(code),
  assigned_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id, role_code)
);

CREATE TABLE IF NOT EXISTS public.core_account_module_access (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  module_code VARCHAR(40) NOT NULL
    CHECK (module_code IN ('elogbook','devi','capa','riski','clean','qa-academy','network')),
  granted_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,module_code)
);
CREATE INDEX IF NOT EXISTS idx_core_module_access_module
  ON public.core_account_module_access(module_code,user_id);

CREATE TABLE IF NOT EXISTS public.core_admin_audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id TEXT NOT NULL,
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  before_data JSONB NULL,
  after_data JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_core_admin_audit_entity
  ON public.core_admin_audit_events(entity_type,entity_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_admin_audit_created
  ON public.core_admin_audit_events(created_at DESC);

CREATE TABLE IF NOT EXISTS public.core_people_profiles (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL DEFAULT '',
  first_name VARCHAR(100) NOT NULL DEFAULT '',
  last_name VARCHAR(100) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  linkedin_url VARCHAR(300) NOT NULL DEFAULT '',
  headline VARCHAR(160) NOT NULL DEFAULT '',
  bio VARCHAR(2000) NOT NULL DEFAULT '',
  visibility VARCHAR(16) NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private','company','network')),
  avatar_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,company_id)
);
CREATE INDEX IF NOT EXISTS idx_core_people_profiles_visibility
  ON public.core_people_profiles(company_id,visibility);

CREATE TABLE IF NOT EXISTS public.core_private_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_company_id TEXT NULL REFERENCES public.companies(id) ON DELETE SET NULL,
  recipient_company_id TEXT NULL REFERENCES public.companies(id) ON DELETE SET NULL,
  subject VARCHAR(180) NOT NULL,
  body VARCHAR(10000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ NULL,
  CONSTRAINT core_private_messages_not_self CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS idx_core_private_messages_inbox
  ON public.core_private_messages(recipient_id,recipient_company_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_private_messages_sent
  ON public.core_private_messages(sender_id,sender_company_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.core_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id TEXT NULL REFERENCES public.companies(id) ON DELETE SET NULL,
  module_code VARCHAR(40) NULL
    CHECK (module_code IS NULL OR module_code IN ('elogbook','devi','capa','riski','clean','qa-academy','network')),
  notification_type VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body VARCHAR(2000) NOT NULL DEFAULT '',
  resource_type VARCHAR(80) NULL,
  resource_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_core_notifications_user_unread
  ON public.core_notifications(user_id,created_at DESC) WHERE read_at IS NULL;

-- Les droits d'accès aux données passent par les services serveur CORE.
-- Aucun privilège direct n'est accordé à PUBLIC.
REVOKE ALL ON public.core_role_catalog,public.core_user_roles,
  public.core_account_module_access,public.core_admin_audit_events,
  public.core_people_profiles,public.core_private_messages,
  public.core_notifications FROM PUBLIC;
