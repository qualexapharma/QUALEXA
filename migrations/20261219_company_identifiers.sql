-- Stable human-readable company identifiers: Company name + sequential number.
CREATE SEQUENCE IF NOT EXISTS public.company_identifier_seq START WITH 1;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS company_identifier text;
WITH ranked AS (
  SELECT id, name, row_number() OVER (ORDER BY created_at, id) AS n
  FROM public.companies
)
UPDATE public.companies c
SET company_identifier = ranked.name || '-' || lpad(ranked.n::text,3,'0')
FROM ranked
WHERE c.id=ranked.id AND (c.company_identifier IS NULL OR c.company_identifier='');
SELECT setval('public.company_identifier_seq', COALESCE((SELECT COUNT(*) FROM public.companies),0)+1, false);
ALTER TABLE public.companies ALTER COLUMN company_identifier SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS companies_company_identifier_uidx ON public.companies(company_identifier);
