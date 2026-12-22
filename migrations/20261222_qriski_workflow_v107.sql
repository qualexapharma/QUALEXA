-- QUALEXA Q-RISKI V1.07 — workflow de revue et approbation.
-- Migration additive uniquement. À appliquer ultérieurement sur Neon Local-dev après validation.
ALTER TABLE public.qri_analyses
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS submitted_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS approved_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS closed_by TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS workflow_comment TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_qri_analyses_status_submitted
  ON public.qri_analyses(company_id,status,submitted_at DESC);
