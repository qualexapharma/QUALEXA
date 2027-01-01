-- QUALEXA CORE — isolation stricte entreprise / site.
-- Migration additive : aucune entreprise, aucun utilisateur et aucun équipement n'est supprimé.
-- Les utilisateurs peuvent avoir un site principal et des accès supplémentaires (AQ multi-sites).
-- Les produits/matières/conditionnements peuvent rester au niveau entreprise ; lots et équipements sont site-scopés.

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_company_id_id
  ON public.users(company_id,id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_master_data_permissions_user_company_fk') THEN
    ALTER TABLE public.core_master_data_permissions
      ADD CONSTRAINT core_master_data_permissions_user_company_fk
      FOREIGN KEY(company_id,user_id) REFERENCES public.users(company_id,id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_user_structure_access_user_company_fk') THEN
    ALTER TABLE public.core_user_structure_access
      ADD CONSTRAINT core_user_structure_access_user_company_fk
      FOREIGN KEY(company_id,user_id) REFERENCES public.users(company_id,id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.core_user_site_access (
  user_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  granted_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,site_id),
  CONSTRAINT core_user_site_access_user_company_fk
    FOREIGN KEY(company_id,user_id) REFERENCES public.users(company_id,id) ON DELETE CASCADE,
  CONSTRAINT core_user_site_access_site_company_fk
    FOREIGN KEY(company_id,site_id) REFERENCES public.sites(company_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_core_user_site_access_company_user
  ON public.core_user_site_access(company_id,user_id);
CREATE INDEX IF NOT EXISTS idx_core_user_site_access_company_site
  ON public.core_user_site_access(company_id,site_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sites_company_code
  ON public.sites(company_id,lower(code))
  WHERE code IS NOT NULL AND btrim(code)<>'';

-- Une personne ne peut avoir d'accès site que dans sa propre entreprise.
CREATE OR REPLACE FUNCTION public.app_can_access_site(target_company TEXT,target_site TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
  SELECT COALESCE(
    public.app_is_admin()
    OR (public.app_same_company(target_company) AND public.app_ctx('role')='structure_moderator')
    OR (
      public.app_same_company(target_company)
      AND EXISTS (
        SELECT 1 FROM public.sites s
        WHERE s.company_id=target_company AND s.id=target_site AND s.active=TRUE
          AND (
            public.app_ctx('site_id')=target_site
            OR EXISTS (
              SELECT 1 FROM public.core_user_site_access usa
              WHERE usa.user_id=public.app_ctx('user_id')
                AND usa.company_id=target_company
                AND usa.site_id=target_site
            )
          )
      )
    ),
    FALSE
  )
$$;

ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sites_company_site_scope ON public.sites;
CREATE POLICY sites_company_site_scope ON public.sites
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (
      public.app_is_admin()
      OR public.app_ctx('role')='structure_moderator'
      OR public.app_can_access_site(company_id,id)
    )
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  );

ALTER TABLE public.core_user_site_access ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_user_site_access_scope ON public.core_user_site_access;
CREATE POLICY core_user_site_access_scope ON public.core_user_site_access
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (
      user_id=public.app_ctx('user_id')
      OR public.app_is_admin()
      OR public.app_ctx('role')='structure_moderator'
    )
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator')
  );

DROP POLICY IF EXISTS equipment_scope ON public.equipment;
CREATE POLICY equipment_scope ON public.equipment
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND public.app_same_department(department)
    AND public.app_can_access_site(company_id,site_id)
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND public.app_same_department(department)
    AND public.app_can_access_site(company_id,site_id)
  );

DROP POLICY IF EXISTS core_master_data_records_scope ON public.core_master_data_records;
CREATE POLICY core_master_data_records_scope ON public.core_master_data_records
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (
      public.app_is_admin()
      OR structure_id IS NULL
      OR public.app_ctx('role')='structure_moderator'
      OR public.app_can_access_structure(company_id,structure_id)
    )
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (
      public.app_is_admin()
      OR structure_id IS NULL
      OR public.app_ctx('role')='structure_moderator'
      OR public.app_can_access_structure(company_id,structure_id)
    )
  );

-- Les modérateurs d'entreprise peuvent administrer les utilisateurs de leur entreprise.
DROP POLICY IF EXISTS user_read_scope ON public.users;
CREATE POLICY user_read_scope ON public.users
  FOR SELECT TO PUBLIC
  USING (
    public.app_is_admin()
    OR id=public.app_ctx('user_id')
    OR (
      public.app_same_company(company_id)
      AND (
        public.app_ctx('role') IN ('quality_assurance','structure_moderator')
        OR department=public.app_ctx('department')
      )
    )
  );

GRANT SELECT,INSERT,UPDATE ON public.sites TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.core_user_site_access TO elogbook_app;
GRANT EXECUTE ON FUNCTION public.app_can_access_site(TEXT,TEXT) TO elogbook_app;

-- Le journal CORE accepte désormais les événements de création, modification
-- et attribution des accès aux sites.
DO $
BEGIN
  ALTER TABLE public.core_master_data_audit_events
    DROP CONSTRAINT IF EXISTS core_master_data_audit_events_category_check;
  ALTER TABLE public.core_master_data_audit_events
    ADD CONSTRAINT core_master_data_audit_events_category_check
    CHECK (category IN ('equipment','products','batches','materials','packaging','other','sites'));
END $;


-- Les rôles complémentaires sont visibles uniquement dans le périmètre entreprise.
ALTER TABLE public.core_user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_user_roles_company_scope ON public.core_user_roles;
CREATE POLICY core_user_roles_company_scope ON public.core_user_roles
  FOR SELECT TO elogbook_app
  USING (
    public.app_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id=core_user_roles.user_id AND public.app_same_company(u.company_id)
    )
  );
GRANT SELECT ON public.core_user_roles TO elogbook_app;
