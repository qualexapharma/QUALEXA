-- QUALEXA E-Logbook: configurable business registers, event history and stock structure.
-- Applied to Neon branch dev-e-logbook (br-dawn-brook-bh775dv8) on 2026-12-19.
-- This migration is additive; it does not delete existing records.

ALTER TABLE public.operations ALTER COLUMN equipment_id DROP NOT NULL;
ALTER TABLE public.operations ADD COLUMN IF NOT EXISTS register_id text;
ALTER TABLE public.operations ADD COLUMN IF NOT EXISTS record_mode text NOT NULL DEFAULT 'B';
ALTER TABLE public.operations ADD CONSTRAINT operations_record_mode_check CHECK (record_mode IN ('A','B'));

CREATE TABLE public.register_definitions (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id),
 structure_id text NOT NULL, department text NOT NULL, name text NOT NULL,
 description text, record_mode text NOT NULL DEFAULT 'B' CHECK (record_mode IN ('A','B')),
 requires_equipment boolean NOT NULL DEFAULT false, fields jsonb NOT NULL DEFAULT '[]'::jsonb,
 active boolean NOT NULL DEFAULT true, created_by_id text REFERENCES public.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id, structure_id, name),
 FOREIGN KEY(company_id, structure_id) REFERENCES public.structures(company_id, id)
);
ALTER TABLE public.operations ADD CONSTRAINT operations_register_id_fkey FOREIGN KEY (register_id) REFERENCES public.register_definitions(id);

CREATE TABLE public.operation_events (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id), operation_id text NOT NULL,
 event_type text NOT NULL CHECK (event_type IN ('start','end')), event_at timestamptz NOT NULL,
 declared_at timestamptz NOT NULL DEFAULT now(), declared_by_id text REFERENCES public.users(id) ON DELETE SET NULL,
 declared_by_name text NOT NULL, description text, status text NOT NULL DEFAULT 'Brouillon',
 workflow_stage text NOT NULL DEFAULT 'realization', event_data jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(operation_id, event_type),
 FOREIGN KEY(company_id, operation_id) REFERENCES public.operations(company_id, id)
);
CREATE TABLE public.operation_event_signatures (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id),
 operation_event_id text NOT NULL REFERENCES public.operation_events(id),
 signature_stage text NOT NULL CHECK (signature_stage IN ('realization','structure_verification','qa_verification')),
 signer_user_id text REFERENCES public.users(id) ON DELETE SET NULL, signer_name text NOT NULL,
 signer_role text, signed_at timestamptz NOT NULL, comment text, signature_meaning text,
 UNIQUE(operation_event_id, signature_stage)
);

CREATE TABLE public.inventory_items (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id),
 code text NOT NULL, name text NOT NULL, category text, unit text NOT NULL,
 lot_number text, expiry_date date, quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
 minimum_quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (minimum_quantity >= 0),
 location text, active boolean NOT NULL DEFAULT true, item_data jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_by_id text REFERENCES public.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id, code, lot_number)
);
CREATE TABLE public.inventory_movements (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id),
 item_id text NOT NULL REFERENCES public.inventory_items(id),
 movement_type text NOT NULL CHECK (movement_type IN ('reception','issue','return','adjustment')),
 quantity numeric(18,4) NOT NULL CHECK (quantity > 0), unit text NOT NULL,
 source_structure_id text, destination_structure_id text, reference text, reason text,
 declared_by_id text REFERENCES public.users(id) ON DELETE SET NULL, declared_by_name text NOT NULL,
 verified_by_id text REFERENCES public.users(id) ON DELETE SET NULL, verified_by_name text,
 status text NOT NULL DEFAULT 'En attente de vérification', declared_at timestamptz NOT NULL DEFAULT now(),
 verified_at timestamptz, movement_data jsonb NOT NULL DEFAULT '{}'::jsonb,
 FOREIGN KEY(company_id, source_structure_id) REFERENCES public.structures(company_id, id),
 FOREIGN KEY(company_id, destination_structure_id) REFERENCES public.structures(company_id, id)
);

CREATE INDEX idx_register_definitions_scope ON public.register_definitions(company_id, structure_id, active);
CREATE INDEX idx_operation_events_operation ON public.operation_events(company_id, operation_id, event_at);
CREATE INDEX idx_inventory_items_scope ON public.inventory_items(company_id, active, name);
CREATE INDEX idx_inventory_movements_item ON public.inventory_movements(company_id, item_id, declared_at DESC);

ALTER TABLE public.register_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_event_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY register_definitions_scope ON public.register_definitions USING (app_same_company(company_id) AND app_same_department(department)) WITH CHECK (app_same_company(company_id) AND app_same_department(department));
CREATE POLICY operation_events_scope ON public.operation_events USING (app_same_company(company_id) AND EXISTS (SELECT 1 FROM public.operations o WHERE o.id = operation_events.operation_id AND o.company_id = operation_events.company_id AND app_same_department(o.department))) WITH CHECK (app_same_company(company_id) AND EXISTS (SELECT 1 FROM public.operations o WHERE o.id = operation_events.operation_id AND o.company_id = operation_events.company_id AND app_same_department(o.department)));
CREATE POLICY operation_event_signatures_scope ON public.operation_event_signatures USING (app_same_company(company_id) AND EXISTS (SELECT 1 FROM public.operation_events e JOIN public.operations o ON o.id=e.operation_id AND o.company_id=e.company_id WHERE e.id=operation_event_signatures.operation_event_id AND app_same_department(o.department))) WITH CHECK (app_same_company(company_id) AND EXISTS (SELECT 1 FROM public.operation_events e JOIN public.operations o ON o.id=e.operation_id AND o.company_id=e.company_id WHERE e.id=operation_event_signatures.operation_event_id AND app_same_department(o.department)));
CREATE POLICY inventory_items_scope ON public.inventory_items USING (app_same_company(company_id) AND (app_is_qa() OR app_same_department('Gestion de stock'))) WITH CHECK (app_same_company(company_id) AND (app_is_qa() OR app_same_department('Gestion de stock')));
CREATE POLICY inventory_movements_scope ON public.inventory_movements USING (app_same_company(company_id) AND (app_is_qa() OR app_same_department('Gestion de stock') OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.source_structure_id AND app_same_department(s.name)) OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.destination_structure_id AND app_same_department(s.name)))) WITH CHECK (app_same_company(company_id) AND (app_is_qa() OR app_same_department('Gestion de stock')));
