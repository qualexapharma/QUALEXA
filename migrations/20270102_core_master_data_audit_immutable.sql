-- QUALEXA CORE — intégrité du journal du référentiel entreprise.
CREATE OR REPLACE FUNCTION public.core_master_data_audit_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'CORE_MASTER_DATA_AUDIT_IMMUTABLE';
END;
$$;

DROP TRIGGER IF EXISTS trg_core_master_data_audit_immutable ON public.core_master_data_audit_events;
CREATE TRIGGER trg_core_master_data_audit_immutable
BEFORE UPDATE OR DELETE ON public.core_master_data_audit_events
FOR EACH ROW EXECUTE FUNCTION public.core_master_data_audit_immutable();
