-- QUALEXA CORE — rôle d'administration d'entreprise
-- Ajout idempotent. Le rôle n'est volontairement pas attribuable depuis
-- l'administration ordinaire : son octroi doit suivre un processus contrôlé.
INSERT INTO public.core_role_catalog(code,label,assignable)
VALUES ('company_admin','Administrateur d’entreprise',FALSE)
ON CONFLICT (code) DO UPDATE SET
  label=EXCLUDED.label,
  assignable=FALSE;
