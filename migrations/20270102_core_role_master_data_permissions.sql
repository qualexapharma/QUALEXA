-- QUALEXA CORE — permissions de création/modification par rôle et entreprise.
-- Une permission individuelle explicite prime sur la règle du rôle.
CREATE TABLE IF NOT EXISTS public.core_role_master_data_permissions (
  company_id text NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role_code text NOT NULL REFERENCES public.core_role_catalog(code) ON DELETE RESTRICT,
  category text NOT NULL CHECK (category IN ('equipment','products','batches','materials','packaging','other')),
  can_create boolean NOT NULL DEFAULT false,
  can_update boolean NOT NULL DEFAULT false,
  updated_by text NULL REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, role_code, category)
);
CREATE INDEX IF NOT EXISTS idx_core_role_master_data_permissions_role
  ON public.core_role_master_data_permissions(company_id, role_code);
ALTER TABLE public.core_role_master_data_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.core_role_master_data_permissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_role_master_data_permissions_select ON public.core_role_master_data_permissions;
CREATE POLICY core_role_master_data_permissions_select
  ON public.core_role_master_data_permissions FOR SELECT TO elogbook_app
  USING (public.app_same_company(company_id));
DROP POLICY IF EXISTS core_role_master_data_permissions_write ON public.core_role_master_data_permissions;
CREATE POLICY core_role_master_data_permissions_write
  ON public.core_role_master_data_permissions FOR ALL TO elogbook_app
  USING (public.app_is_admin() OR (public.app_same_company(company_id) AND public.app_ctx('role')='structure_moderator'))
  WITH CHECK (public.app_is_admin() OR (public.app_same_company(company_id) AND public.app_ctx('role')='structure_moderator'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.core_role_master_data_permissions TO elogbook_app;
