-- QUALEXA Q-RISKI V1.17 — réexamens persistants.
-- Migration additive à examiner et appliquer explicitement sur Neon Local-dev après validation.
CREATE TABLE IF NOT EXISTS public.qri_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES public.qri_analyses(id) ON DELETE CASCADE,
  reviewer_user_id TEXT NOT NULL REFERENCES public.users(id),
  reviewed_at TIMESTAMPTZ NOT NULL,
  conclusion TEXT NOT NULL CHECK (length(btrim(conclusion)) > 0),
  confirmed_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(confirmed_item_ids) = 'array'),
  checklist_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(checklist_snapshot) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_qri_reviews_analysis_date
  ON public.qri_reviews(analysis_id, reviewed_at DESC, id DESC);
REVOKE ALL ON public.qri_reviews FROM PUBLIC;
