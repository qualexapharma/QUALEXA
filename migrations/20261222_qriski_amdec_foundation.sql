-- QUALEXA Q-RISKI V1.02–V1.04
-- Cible exclusive : Neon Local-dev. Migration additive et idempotente.
CREATE TABLE IF NOT EXISTS public.qri_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id TEXT NOT NULL REFERENCES public.companies(id),
  structure_id TEXT NULL,
  analysis_number VARCHAR(40) NOT NULL,
  title VARCHAR(240) NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT '',
  process_name VARCHAR(180) NOT NULL DEFAULT '',
  department VARCHAR(160) NOT NULL DEFAULT '',
  method VARCHAR(24) NOT NULL CHECK (method IN ('amdec_simple','amdec_developpee')),
  status VARCHAR(24) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','in_review','approved','closed','archived')),
  owner_user_id TEXT NOT NULL REFERENCES public.users(id),
  team JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(team) = 'array'),
  reference_documents JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(reference_documents) = 'array'),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT qri_analysis_number_company_unique UNIQUE(company_id, analysis_number),
  CONSTRAINT qri_analysis_company_structure_fkey FOREIGN KEY(company_id,structure_id) REFERENCES public.structures(company_id,id)
);
CREATE INDEX IF NOT EXISTS idx_qri_analyses_company_updated
  ON public.qri_analyses(company_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_qri_analyses_owner_status
  ON public.qri_analyses(owner_user_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.qri_analysis_counters (
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  analysis_year INTEGER NOT NULL CHECK (analysis_year BETWEEN 2000 AND 9999),
  last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  PRIMARY KEY(company_id, analysis_year)
);

CREATE TABLE IF NOT EXISTS public.qri_risk_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES public.qri_analyses(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  process_step TEXT NOT NULL DEFAULT '',
  function_or_element TEXT NOT NULL DEFAULT '',
  failure_mode TEXT NOT NULL,
  causes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(causes) = 'array'),
  effects JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(effects) = 'array'),
  existing_prevention TEXT NOT NULL DEFAULT '',
  existing_detection TEXT NOT NULL DEFAULT '',
  severity SMALLINT NOT NULL CHECK (severity BETWEEN 1 AND 5),
  occurrence SMALLINT NOT NULL CHECK (occurrence BETWEEN 1 AND 5),
  detectability SMALLINT NOT NULL CHECK (detectability BETWEEN 1 AND 5),
  initial_npr INTEGER GENERATED ALWAYS AS (severity * occurrence * detectability) STORED,
  severity_rationale TEXT NOT NULL,
  occurrence_rationale TEXT NOT NULL,
  detectability_rationale TEXT NOT NULL,
  residual_severity SMALLINT NULL CHECK (residual_severity BETWEEN 1 AND 5),
  residual_occurrence SMALLINT NULL CHECK (residual_occurrence BETWEEN 1 AND 5),
  residual_detectability SMALLINT NULL CHECK (residual_detectability BETWEEN 1 AND 5),
  residual_npr INTEGER GENERATED ALWAYS AS (
    CASE WHEN residual_severity IS NOT NULL AND residual_occurrence IS NOT NULL
      AND residual_detectability IS NOT NULL
    THEN residual_severity * residual_occurrence * residual_detectability ELSE NULL END
  ) STORED,
  residual_severity_rationale TEXT NOT NULL DEFAULT '',
  residual_occurrence_rationale TEXT NOT NULL DEFAULT '',
  residual_detectability_rationale TEXT NOT NULL DEFAULT '',
  residual_acceptability TEXT NOT NULL DEFAULT '',
  extended_details JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(extended_details) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT qri_residual_scores_all_or_none CHECK (
    (residual_severity IS NULL AND residual_occurrence IS NULL AND residual_detectability IS NULL)
    OR (residual_severity IS NOT NULL AND residual_occurrence IS NOT NULL AND residual_detectability IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_qri_risk_items_analysis_order
  ON public.qri_risk_items(analysis_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS public.qri_control_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  risk_item_id UUID NOT NULL REFERENCES public.qri_risk_items(id) ON DELETE CASCADE,
  action_type VARCHAR(24) NOT NULL DEFAULT 'prevention'
    CHECK (action_type IN ('elimination','prevention','protection','detection','monitoring')),
  description TEXT NOT NULL,
  responsible_user_id TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  responsible_name VARCHAR(180) NOT NULL DEFAULT '',
  due_date DATE NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'planned'
    CHECK (status IN ('to_define','planned','in_progress','completed','verified','ineffective','cancelled')),
  completion_evidence TEXT NOT NULL DEFAULT '',
  effectiveness_result TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ NULL,
  verified_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_qri_actions_risk_status
  ON public.qri_control_actions(risk_item_id, status, due_date);

CREATE TABLE IF NOT EXISTS public.qri_audit_events (
  id BIGSERIAL PRIMARY KEY,
  analysis_id UUID NOT NULL REFERENCES public.qri_analyses(id) ON DELETE CASCADE,
  actor_user_id TEXT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  event_type VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  before_data JSONB NULL,
  after_data JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_qri_audit_analysis_date
  ON public.qri_audit_events(analysis_id, created_at DESC);

REVOKE ALL ON public.qri_analyses, public.qri_analysis_counters, public.qri_risk_items,
  public.qri_control_actions, public.qri_audit_events FROM PUBLIC;
