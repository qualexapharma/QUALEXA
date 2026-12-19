-- Canonical user authorization: one role field replaces the legacy role + level pair.
BEGIN;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_check;

DROP POLICY IF EXISTS user_read_scope ON public.users;
DROP POLICY IF EXISTS user_update_scope ON public.users;
DROP POLICY IF EXISTS user_write_scope ON public.users;

UPDATE public.users
SET role = CASE
  WHEN role IN ('admin', 'global_admin') OR level = 'admin' THEN 'global_admin'
  WHEN role = 'quality_assurance' OR level = 'qa' THEN 'quality_assurance'
  WHEN role = 'structure_moderator' OR level = 'moderator' THEN 'structure_moderator'
  WHEN role = 'structure_verifier' OR level = 'verifier' THEN 'structure_verifier'
  ELSE 'collaborator'
END;

ALTER TABLE public.users ADD CONSTRAINT users_check CHECK ((role = 'global_admin') OR company_id IS NOT NULL);
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('global_admin', 'structure_moderator', 'structure_verifier', 'collaborator', 'quality_assurance'));

CREATE OR REPLACE FUNCTION public.app_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $function$
  SELECT COALESCE(public.app_ctx('role') = 'global_admin' OR public.app_ctx('is_admin') = 'true', false)
$function$;

CREATE OR REPLACE FUNCTION public.app_is_qa()
RETURNS boolean
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $function$
  SELECT COALESCE(public.app_ctx('role') = 'quality_assurance', false)
$function$;

CREATE POLICY user_read_scope ON public.users
FOR SELECT
USING (
  app_is_admin()
  OR id = app_ctx('user_id')
  OR (
    app_same_company(company_id)
    AND (app_is_qa() OR department = app_ctx('department'))
  )
);

CREATE POLICY user_update_scope ON public.users
FOR UPDATE
USING (
  app_is_admin()
  OR (
    app_same_company(company_id)
    AND app_ctx('role') = 'structure_moderator'
    AND department = app_ctx('department')
    AND role = 'collaborator'
  )
)
WITH CHECK (
  app_is_admin()
  OR (
    app_same_company(company_id)
    AND app_ctx('role') = 'structure_moderator'
    AND department = app_ctx('department')
    AND role = 'collaborator'
  )
);

CREATE POLICY user_write_scope ON public.users
FOR INSERT
WITH CHECK (
  app_is_admin()
  OR (
    app_same_company(company_id)
    AND app_ctx('role') = 'structure_moderator'
    AND department = app_ctx('department')
    AND role = 'collaborator'
  )
);

ALTER TABLE public.users DROP COLUMN level;

COMMIT;
