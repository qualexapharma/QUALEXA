-- QUALEXA CORE — référentiels entreprise et habilitations granulaires
-- Migration additive pour Neon Local-dev.
-- Les tables historiques users, companies, structures et equipment restent canoniques.
-- Les lots sont obligatoirement rattachés à un site de fabrication.
-- Les produits sans site restent partageables au niveau de l'entreprise.

CREATE TABLE IF NOT EXISTS public.core_master_data_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  company_id TEXT NOT NULL REFERENCES public.companies(id),
  category TEXT NOT NULL CHECK (category IN ('products','batches','materials','packaging','other')),
  site_id TEXT NULL,
  structure_id TEXT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','quarantined','obsolete')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT NOT NULL REFERENCES public.users(id),
  updated_by TEXT NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT core_master_data_records_company_id_id_key UNIQUE(company_id,id),
  CONSTRAINT core_master_data_records_site_fk FOREIGN KEY(company_id,site_id) REFERENCES public.sites(company_id,id),
  CONSTRAINT core_master_data_records_structure_fk FOREIGN KEY(company_id,structure_id) REFERENCES public.structures(company_id,id),
  CONSTRAINT core_master_data_batch_site_required CHECK (category <> 'batches' OR site_id IS NOT NULL),
  CONSTRAINT core_master_data_code_nonempty CHECK (length(btrim(code)) > 0),
  CONSTRAINT core_master_data_name_nonempty CHECK (length(btrim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_core_master_data_company_category_code
  ON public.core_master_data_records(company_id,category,lower(code))
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_core_master_data_company_category
  ON public.core_master_data_records(company_id,category,updated_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_core_master_data_site_structure
  ON public.core_master_data_records(company_id,site_id,structure_id)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.core_master_data_permissions (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('equipment','products','batches','materials','packaging','other')),
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_update BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,category)
);
CREATE INDEX IF NOT EXISTS idx_core_master_data_permissions_company
  ON public.core_master_data_permissions(company_id,user_id);

CREATE TABLE IF NOT EXISTS public.core_user_structure_access (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  structure_id TEXT NOT NULL,
  granted_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,structure_id),
  CONSTRAINT core_user_structure_access_structure_fk
    FOREIGN KEY(company_id,structure_id) REFERENCES public.structures(company_id,id)
);
CREATE INDEX IF NOT EXISTS idx_core_user_structure_access_company
  ON public.core_user_structure_access(company_id,user_id);

CREATE TABLE IF NOT EXISTS public.core_master_data_audit_events (
  id BIGSERIAL PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES public.companies(id),
  actor_id TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('CREATE','UPDATE','PERMISSION_UPDATE')),
  category TEXT NOT NULL CHECK (category IN ('equipment','products','batches','materials','packaging','other')),
  record_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  before_data JSONB NULL,
  after_data JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_core_master_data_audit_company_time
  ON public.core_master_data_audit_events(company_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_master_data_audit_record
  ON public.core_master_data_audit_events(category,record_id,created_at DESC);

-- La fonction applique l'affectation de structure issue de la session et les
-- affectations supplémentaires explicites (notamment pour les comptes AQ).
CREATE OR REPLACE FUNCTION public.app_can_access_structure(target_company TEXT,target_structure TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
  SELECT COALESCE(
    public.app_is_admin()
    OR public.app_ctx('structure_id')=target_structure
    OR EXISTS (
      SELECT 1 FROM public.core_user_structure_access usa
      WHERE usa.user_id=public.app_ctx('user_id')
        AND usa.company_id=target_company
        AND usa.structure_id=target_structure
    ),
    FALSE
  )
$$;

ALTER TABLE public.core_master_data_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.core_master_data_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.core_user_structure_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.core_master_data_audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS core_master_data_records_scope ON public.core_master_data_records;
CREATE POLICY core_master_data_records_scope ON public.core_master_data_records
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('site_id') IS NULL OR site_id IS NULL OR site_id=public.app_ctx('site_id'))
    AND (
      public.app_is_admin()
      OR structure_id IS NULL
      OR public.app_ctx('role')='structure_moderator'
      OR public.app_can_access_structure(company_id,structure_id)
      OR (public.app_is_qa() AND structure_id=public.app_ctx('structure_id'))
    )
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('site_id') IS NULL OR site_id IS NULL OR site_id=public.app_ctx('site_id'))
    AND (
      public.app_is_admin()
      OR structure_id IS NULL
      OR public.app_ctx('role')='structure_moderator'
      OR public.app_can_access_structure(company_id,structure_id)
      OR (public.app_is_qa() AND structure_id=public.app_ctx('structure_id'))
    )
  );

DROP POLICY IF EXISTS core_master_data_permissions_scope ON public.core_master_data_permissions;
CREATE POLICY core_master_data_permissions_scope ON public.core_master_data_permissions
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (user_id=public.app_ctx('user_id') OR public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  );

DROP POLICY IF EXISTS core_user_structure_access_scope ON public.core_user_structure_access;
CREATE POLICY core_user_structure_access_scope ON public.core_user_structure_access
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (user_id=public.app_ctx('user_id') OR public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  );

DROP POLICY IF EXISTS core_master_data_audit_scope ON public.core_master_data_audit_events;
CREATE POLICY core_master_data_audit_scope ON public.core_master_data_audit_events
  FOR SELECT TO elogbook_app
  USING (public.app_same_company(company_id));

DROP POLICY IF EXISTS core_master_data_audit_insert ON public.core_master_data_audit_events;
CREATE POLICY core_master_data_audit_insert ON public.core_master_data_audit_events
  FOR INSERT TO elogbook_app
  WITH CHECK (public.app_same_company(company_id) AND actor_id=public.app_ctx('user_id'));

GRANT SELECT,INSERT,UPDATE ON public.core_master_data_records TO elogbook_app;
GRANT SELECT,INSERT,UPDATE ON public.core_master_data_permissions TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.core_user_structure_access TO elogbook_app;
GRANT SELECT,INSERT ON public.core_master_data_audit_events TO elogbook_app;
GRANT USAGE,SELECT ON SEQUENCE public.core_master_data_audit_events_id_seq TO elogbook_app;
REVOKE UPDATE,DELETE,TRUNCATE ON public.core_master_data_audit_events FROM elogbook_app;
REVOKE ALL ON public.core_master_data_records,public.core_master_data_permissions,
  public.core_user_structure_access,public.core_master_data_audit_events FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_can_access_structure(TEXT,TEXT) TO elogbook_app;
