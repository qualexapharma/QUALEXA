-- QUALEXA CORE — rendre le code site obligatoire et non vide.
-- Les sites sont actuellement vides sur Local-dev ; aucune donnée existante n'est modifiée.
-- L'unicité du code par entreprise est déjà assurée par uq_sites_company_code.

ALTER TABLE public.sites
  ALTER COLUMN code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.sites'::regclass
      AND conname='sites_code_nonempty'
  ) THEN
    ALTER TABLE public.sites
      ADD CONSTRAINT sites_code_nonempty
      CHECK (length(btrim(code)) > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.sites'::regclass
      AND conname='sites_name_nonempty'
  ) THEN
    ALTER TABLE public.sites
      ADD CONSTRAINT sites_name_nonempty
      CHECK (length(btrim(name)) > 0);
  END IF;
END $$;
