-- QUALEXA CORE — administration centrale V1.1.0
-- PostgreSQL 14+ ; à appliquer par le pipeline de migrations serveur.
-- Les comptes QUALEXA sont la source de vérité. Les sujets d'authentification
-- restent liés par auth_subject_id à l'IdP / service d'authentification CORE.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS core_admin_organizations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name VARCHAR(160) NOT NULL,
  legal_name VARCHAR(200) NOT NULL DEFAULT '',
  country VARCHAR(100) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_core_admin_organizations_name ON core_admin_organizations (LOWER(name));

CREATE TABLE IF NOT EXISTS core_admin_structures (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  company_id TEXT NOT NULL REFERENCES core_admin_organizations(id),
  name VARCHAR(120) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, name)
);
CREATE INDEX IF NOT EXISTS idx_core_admin_structures_company ON core_admin_structures(company_id, status);

CREATE TABLE IF NOT EXISTS core_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  auth_subject_id TEXT UNIQUE,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  username VARCHAR(80) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL,
  company_id TEXT NOT NULL REFERENCES core_admin_organizations(id),
  structure_id TEXT NOT NULL REFERENCES core_admin_structures(id),
  status VARCHAR(24) NOT NULL DEFAULT 'pending_activation'
    CHECK (status IN ('pending_activation','active','suspended','disabled')),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_core_accounts_email_lower ON core_accounts (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_core_accounts_company_status ON core_accounts(company_id,status);
CREATE INDEX IF NOT EXISTS idx_core_accounts_name ON core_accounts(LOWER(last_name),LOWER(first_name));

CREATE TABLE IF NOT EXISTS core_account_roles (
  account_id TEXT NOT NULL REFERENCES core_accounts(id),
  role_code VARCHAR(80) NOT NULL,
  assigned_by TEXT NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(account_id,role_code)
);
CREATE TABLE IF NOT EXISTS core_account_module_access (
  account_id TEXT NOT NULL REFERENCES core_accounts(id),
  module_code VARCHAR(40) NOT NULL CHECK (module_code IN ('elogbook','devi','capa','riski','clean','qa-academy','network')),
  granted_by TEXT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(account_id,module_code)
);

CREATE TABLE IF NOT EXISTS core_account_invitations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  account_id TEXT NOT NULL REFERENCES core_accounts(id),
  email VARCHAR(254) NOT NULL,
  delivery_ref TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','accepted','expired','failed')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_core_account_invitations_account ON core_account_invitations(account_id,created_at DESC);

CREATE TABLE IF NOT EXISTS core_admin_audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id TEXT NOT NULL,
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_core_admin_audit_entity ON core_admin_audit_events(entity_type,entity_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_admin_audit_created ON core_admin_audit_events(created_at DESC);

-- Le catalogue des rôles attribuables ne contient volontairement pas global_admin.
-- Le premier administrateur global est provisionné hors interface via une procédure
-- d'amorçage contrôlée et auditée, jamais par auto-attribution.
CREATE TABLE IF NOT EXISTS core_role_catalog (
  code VARCHAR(80) PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  assignable BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO core_role_catalog(code,label,assignable) VALUES
 ('collaborator','Collaborateur',TRUE),
 ('structure_verifier','Vérificateur structure',TRUE),
 ('structure_moderator','Modérateur structure',TRUE),
 ('quality_assurance','Assurance qualité',TRUE),
 ('devi_investigator','Investigateur déviation',TRUE),
 ('devi_lead_investigator','Investigateur principal déviation',TRUE)
ON CONFLICT(code) DO NOTHING;

CREATE OR REPLACE FUNCTION core_admin_audit_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'CORE_ADMIN_AUDIT_IMMUTABLE';
END;
$$;
DROP TRIGGER IF EXISTS trg_core_admin_audit_immutable ON core_admin_audit_events;
CREATE TRIGGER trg_core_admin_audit_immutable
BEFORE UPDATE OR DELETE ON core_admin_audit_events
FOR EACH ROW EXECUTE FUNCTION core_admin_audit_immutable();

REVOKE ALL ON core_admin_organizations,core_admin_structures,core_accounts,
  core_account_roles,core_account_module_access,core_account_invitations,
  core_admin_audit_events,core_role_catalog FROM PUBLIC;
