-- QUALEXA E-Logbook GMP
-- Extension of the business-register/inventory workflow on dev.
-- This migration is additive and does not alter existing operational records.

CREATE TABLE IF NOT EXISTS public.inventory_movement_signatures (
  id text PRIMARY KEY,
  company_id text NOT NULL,
  movement_id text NOT NULL REFERENCES public.inventory_movements(id),
  signature_stage text NOT NULL CHECK (signature_stage IN ('realization','structure_verification','qa_verification')),
  signer_user_id text,
  signer_name text NOT NULL,
  signer_role text,
  signed_at timestamptz NOT NULL,
  comment text,
  signature_meaning text,
  UNIQUE (movement_id, signature_stage)
);

CREATE INDEX IF NOT EXISTS idx_inventory_movement_signatures_movement
  ON public.inventory_movement_signatures(movement_id);

ALTER TABLE public.inventory_movement_signatures ENABLE ROW LEVEL SECURITY;

CREATE POLICY inventory_movement_signatures_scope_select
  ON public.inventory_movement_signatures FOR SELECT
  USING (public.app_same_company(company_id) AND EXISTS (
    SELECT 1 FROM public.inventory_movements m
    WHERE m.id=inventory_movement_signatures.movement_id
      AND m.company_id=inventory_movement_signatures.company_id
      AND (public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')
        OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=m.source_structure_id AND public.app_same_department(s.name))
        OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=m.destination_structure_id AND public.app_same_department(s.name)))
  ));

CREATE POLICY inventory_movement_signatures_company_insert
  ON public.inventory_movement_signatures FOR INSERT
  WITH CHECK (public.app_same_company(company_id));

DROP POLICY IF EXISTS inventory_items_scope ON public.inventory_items;
CREATE POLICY inventory_items_select_company
  ON public.inventory_items FOR SELECT
  USING (public.app_same_company(company_id));
CREATE POLICY inventory_items_insert_stock
  ON public.inventory_items FOR INSERT
  WITH CHECK (public.app_same_company(company_id) AND
    (public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')));
CREATE POLICY inventory_items_update_stock
  ON public.inventory_items FOR UPDATE
  USING (public.app_same_company(company_id) AND
    (public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')))
  WITH CHECK (public.app_same_company(company_id) AND
    (public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')));

DROP POLICY IF EXISTS inventory_movements_scope ON public.inventory_movements;
CREATE POLICY inventory_movements_select_scope
  ON public.inventory_movements FOR SELECT
  USING (public.app_same_company(company_id) AND (
    public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.source_structure_id AND public.app_same_department(s.name))
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.destination_structure_id AND public.app_same_department(s.name))
  ));
CREATE POLICY inventory_movements_insert_scope
  ON public.inventory_movements FOR INSERT
  WITH CHECK (public.app_same_company(company_id) AND (
    public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.destination_structure_id AND public.app_same_department(s.name))
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.source_structure_id AND public.app_same_department(s.name))
  ));
CREATE POLICY inventory_movements_update_scope
  ON public.inventory_movements FOR UPDATE
  USING (public.app_same_company(company_id) AND (
    public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.destination_structure_id AND public.app_same_department(s.name))
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.source_structure_id AND public.app_same_department(s.name))
  ))
  WITH CHECK (public.app_same_company(company_id) AND (
    public.app_is_admin() OR public.app_is_qa() OR public.app_same_department('Gestion de stock')
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.destination_structure_id AND public.app_same_department(s.name))
    OR EXISTS (SELECT 1 FROM public.structures s WHERE s.id=inventory_movements.source_structure_id AND public.app_same_department(s.name))
  ));
