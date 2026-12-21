-- QUALEXA CORE — profils et messagerie privée
-- Migration V1.0.0 — PostgreSQL
-- Les identifiants utilisateur/entreprise sont des références logiques au CORE
-- existant : aucune table parallèle de comptes ou d'organisations n'est créée.
-- Appliquer via le mécanisme de migration serveur approuvé, jamais depuis le navigateur.

CREATE TABLE IF NOT EXISTS core_people_profiles (
  user_id TEXT NOT NULL,
  company_id TEXT NOT NULL DEFAULT '',
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  linkedin_url VARCHAR(300) NOT NULL DEFAULT '',
  headline VARCHAR(160) NOT NULL DEFAULT '',
  bio VARCHAR(2000) NOT NULL DEFAULT '',
  visibility VARCHAR(16) NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'company', 'network')),
  avatar_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_core_people_profiles_visibility
  ON core_people_profiles (company_id, visibility);

CREATE TABLE IF NOT EXISTS core_private_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  sender_company_id TEXT NULL,
  recipient_company_id TEXT NULL,
  subject VARCHAR(180) NOT NULL,
  body VARCHAR(10000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ NULL,
  CONSTRAINT core_private_messages_not_self CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_core_private_messages_inbox
  ON core_private_messages (recipient_id, recipient_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_core_private_messages_sent
  ON core_private_messages (sender_id, sender_company_id, created_at DESC);

-- Aucun droit d'accès direct accordé aux rôles applicatifs navigateur.
-- Les accès doivent passer par le serveur authentifié et le repository CORE.
