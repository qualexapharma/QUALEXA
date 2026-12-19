-- Append-only protections for GMP event facts and electronic signatures.
-- Workflow status fields remain updateable; event facts and signature rows do not.

CREATE OR REPLACE FUNCTION public.protect_operation_event_facts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Operation events are append-only; deletion is prohibited.'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.company_id IS DISTINCT FROM OLD.company_id OR
     NEW.operation_id IS DISTINCT FROM OLD.operation_id OR NEW.event_type IS DISTINCT FROM OLD.event_type OR
     NEW.event_at IS DISTINCT FROM OLD.event_at OR NEW.declared_at IS DISTINCT FROM OLD.declared_at OR
     NEW.declared_by_id IS DISTINCT FROM OLD.declared_by_id OR NEW.declared_by_name IS DISTINCT FROM OLD.declared_by_name OR
     NEW.description IS DISTINCT FROM OLD.description THEN
    RAISE EXCEPTION 'Operation event facts are immutable; use a documented correction process.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_operation_event_facts_immutable ON public.operation_events;
CREATE TRIGGER trg_operation_event_facts_immutable BEFORE UPDATE OR DELETE ON public.operation_events
FOR EACH ROW EXECUTE FUNCTION public.protect_operation_event_facts();

CREATE OR REPLACE FUNCTION public.protect_inventory_movement_facts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Inventory movements are append-only; deletion is prohibited.'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.company_id IS DISTINCT FROM OLD.company_id OR
     NEW.item_id IS DISTINCT FROM OLD.item_id OR NEW.movement_type IS DISTINCT FROM OLD.movement_type OR
     NEW.quantity IS DISTINCT FROM OLD.quantity OR NEW.unit IS DISTINCT FROM OLD.unit OR
     NEW.source_structure_id IS DISTINCT FROM OLD.source_structure_id OR
     NEW.destination_structure_id IS DISTINCT FROM OLD.destination_structure_id OR
     NEW.reference IS DISTINCT FROM OLD.reference OR NEW.reason IS DISTINCT FROM OLD.reason OR
     NEW.declared_by_id IS DISTINCT FROM OLD.declared_by_id OR NEW.declared_by_name IS DISTINCT FROM OLD.declared_by_name OR
     NEW.declared_at IS DISTINCT FROM OLD.declared_at OR NEW.movement_data IS DISTINCT FROM OLD.movement_data THEN
    RAISE EXCEPTION 'Inventory movement facts are immutable; use a compensating movement.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_inventory_movement_facts_immutable ON public.inventory_movements;
CREATE TRIGGER trg_inventory_movement_facts_immutable BEFORE UPDATE OR DELETE ON public.inventory_movements
FOR EACH ROW EXECUTE FUNCTION public.protect_inventory_movement_facts();

CREATE OR REPLACE FUNCTION public.prevent_signature_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Electronic signatures are immutable; update and deletion are prohibited.';
END $$;

DROP TRIGGER IF EXISTS trg_operation_event_signatures_immutable ON public.operation_event_signatures;
CREATE TRIGGER trg_operation_event_signatures_immutable BEFORE UPDATE OR DELETE ON public.operation_event_signatures
FOR EACH ROW EXECUTE FUNCTION public.prevent_signature_mutation();

DROP TRIGGER IF EXISTS trg_inventory_movement_signatures_immutable ON public.inventory_movement_signatures;
CREATE TRIGGER trg_inventory_movement_signatures_immutable BEFORE UPDATE OR DELETE ON public.inventory_movement_signatures
FOR EACH ROW EXECUTE FUNCTION public.prevent_signature_mutation();
