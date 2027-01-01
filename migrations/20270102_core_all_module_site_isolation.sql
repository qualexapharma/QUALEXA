-- QUALEXA — appliquer le périmètre entreprise/site aux tables métier partagées.
-- Les lignes historiques ne sont ni supprimées ni réattribuées automatiquement.
-- Les lignes sans site restent des lignes d'entreprise ; les opérations et équipements
-- doivent porter un site pour être visibles aux comptes non administrateurs.

ALTER TABLE public.audit_events ADD COLUMN IF NOT EXISTS site_id TEXT NULL;
ALTER TABLE public.core_master_data_audit_events ADD COLUMN IF NOT EXISTS site_id TEXT NULL;
ALTER TABLE public.core_notifications ADD COLUMN IF NOT EXISTS site_id TEXT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_events_company_site_fk') THEN
    ALTER TABLE public.audit_events
      ADD CONSTRAINT audit_events_company_site_fk
      FOREIGN KEY(company_id,site_id) REFERENCES public.sites(company_id,id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_master_data_audit_company_site_fk') THEN
    ALTER TABLE public.core_master_data_audit_events
      ADD CONSTRAINT core_master_data_audit_company_site_fk
      FOREIGN KEY(company_id,site_id) REFERENCES public.sites(company_id,id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_notifications_company_site_fk') THEN
    ALTER TABLE public.core_notifications
      ADD CONSTRAINT core_notifications_company_site_fk
      FOREIGN KEY(company_id,site_id) REFERENCES public.sites(company_id,id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_audit_events_company_site_time
  ON public.audit_events(company_id,site_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_master_data_audit_company_site_time
  ON public.core_master_data_audit_events(company_id,site_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_core_notifications_company_site_user
  ON public.core_notifications(company_id,site_id,user_id);

-- Paramètres et définitions de registres : les références de site ne sont
-- accessibles qu'aux comptes autorisés sur ce site.
DROP POLICY IF EXISTS settings_scope ON public.company_settings;
CREATE POLICY settings_scope ON public.company_settings
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_admin() OR public.app_is_qa() OR public.app_ctx('role')='structure_moderator' OR department=public.app_ctx('department'))
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_admin() OR public.app_is_qa() OR public.app_ctx('role')='structure_moderator' OR department=public.app_ctx('department'))
  );

DROP POLICY IF EXISTS operations_scope ON public.operations;
CREATE POLICY operations_scope ON public.operations
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND public.app_same_department(department)
    AND public.app_can_access_site(company_id,site_id)
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND public.app_same_department(department)
    AND public.app_can_access_site(company_id,site_id)
  );

DROP POLICY IF EXISTS register_definitions_scope ON public.register_definitions;
CREATE POLICY register_definitions_scope ON public.register_definitions
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator' OR public.app_can_access_structure(company_id,structure_id))
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_admin() OR public.app_ctx('role')='structure_moderator' OR public.app_can_access_structure(company_id,structure_id))
  );

DROP POLICY IF EXISTS audit_scope ON public.audit_events;
CREATE POLICY audit_scope ON public.audit_events
  FOR ALL TO elogbook_app
  USING (
    company_id IS NOT NULL
    AND public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_qa() OR department IS NULL OR public.app_same_department(department))
  )
  WITH CHECK (
    company_id IS NOT NULL
    AND public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (public.app_is_qa() OR department IS NULL OR public.app_same_department(department))
  );

DROP POLICY IF EXISTS core_master_data_audit_scope ON public.core_master_data_audit_events;
CREATE POLICY core_master_data_audit_scope ON public.core_master_data_audit_events
  FOR SELECT TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
  );
DROP POLICY IF EXISTS core_master_data_audit_insert ON public.core_master_data_audit_events;
CREATE POLICY core_master_data_audit_insert ON public.core_master_data_audit_events
  FOR INSERT TO elogbook_app
  WITH CHECK (
    public.app_same_company(company_id)
    AND actor_id=public.app_ctx('user_id')
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
  );

-- Q-RISKI : analyse, risques, actions et audit héritent du site de l'analyse.
ALTER TABLE public.qri_analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qri_analyses_scope ON public.qri_analyses;
CREATE POLICY qri_analyses_scope ON public.qri_analyses
  FOR ALL TO elogbook_app
  USING (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (structure_id IS NULL OR public.app_is_admin() OR public.app_ctx('role')='structure_moderator' OR public.app_can_access_structure(company_id,structure_id))
  )
  WITH CHECK (
    public.app_same_company(company_id)
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
    AND (structure_id IS NULL OR public.app_is_admin() OR public.app_ctx('role')='structure_moderator' OR public.app_can_access_structure(company_id,structure_id))
  );

ALTER TABLE public.qri_analysis_counters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qri_analysis_counters_scope ON public.qri_analysis_counters;
CREATE POLICY qri_analysis_counters_scope ON public.qri_analysis_counters
  FOR ALL TO elogbook_app
  USING (public.app_same_company(company_id))
  WITH CHECK (public.app_same_company(company_id));

ALTER TABLE public.qri_risk_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qri_risk_items_scope ON public.qri_risk_items;
CREATE POLICY qri_risk_items_scope ON public.qri_risk_items
  FOR ALL TO elogbook_app
  USING (EXISTS (
    SELECT 1 FROM public.qri_analyses a
    WHERE a.id=qri_risk_items.analysis_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.qri_analyses a
    WHERE a.id=qri_risk_items.analysis_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ));

ALTER TABLE public.qri_control_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qri_control_actions_scope ON public.qri_control_actions;
CREATE POLICY qri_control_actions_scope ON public.qri_control_actions
  FOR ALL TO elogbook_app
  USING (EXISTS (
    SELECT 1 FROM public.qri_risk_items ri
    JOIN public.qri_analyses a ON a.id=ri.analysis_id
    WHERE ri.id=qri_control_actions.risk_item_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.qri_risk_items ri
    JOIN public.qri_analyses a ON a.id=ri.analysis_id
    WHERE ri.id=qri_control_actions.risk_item_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ));

ALTER TABLE public.qri_audit_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qri_audit_events_scope ON public.qri_audit_events;
CREATE POLICY qri_audit_events_scope ON public.qri_audit_events
  FOR ALL TO elogbook_app
  USING (EXISTS (
    SELECT 1 FROM public.qri_analyses a
    WHERE a.id=qri_audit_events.analysis_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.qri_analyses a
    WHERE a.id=qri_audit_events.analysis_id
      AND public.app_same_company(a.company_id)
      AND (a.site_id IS NULL OR public.app_can_access_site(a.company_id,a.site_id))
  ));

-- Notifications strictement personnelles ; le company_id reste une deuxième barrière.
ALTER TABLE public.core_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_notifications_user_scope ON public.core_notifications;
CREATE POLICY core_notifications_user_scope ON public.core_notifications
  FOR ALL TO elogbook_app
  USING (
    user_id=public.app_ctx('user_id')
    AND (company_id IS NULL OR public.app_same_company(company_id))
    AND (site_id IS NULL OR public.app_can_access_site(company_id,site_id))
  )
  WITH CHECK (
    user_id=public.app_ctx('user_id')
    AND (company_id IS NULL OR public.app_same_company(company_id))
  );

GRANT SELECT,INSERT,UPDATE,DELETE ON public.company_settings TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.operations TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.register_definitions TO elogbook_app;
GRANT SELECT,INSERT ON public.audit_events TO elogbook_app;
REVOKE UPDATE,DELETE,TRUNCATE ON public.audit_events FROM elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.qri_analyses TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.qri_analysis_counters TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.qri_risk_items TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.qri_control_actions TO elogbook_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.qri_audit_events TO elogbook_app;
GRANT SELECT,INSERT,UPDATE ON public.core_notifications TO elogbook_app;
GRANT USAGE,SELECT ON SEQUENCE public.qri_audit_events_id_seq TO elogbook_app;


DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_notifications_site_requires_company') THEN
    ALTER TABLE public.core_notifications
      ADD CONSTRAINT core_notifications_site_requires_company
      CHECK (site_id IS NULL OR company_id IS NOT NULL);
  END IF;
END $;

-- Pour les événements historiques futurs, le site est dérivé de l'opération
-- ou de l'équipement lorsqu'il n'est pas fourni explicitement.
CREATE OR REPLACE FUNCTION public.audit_events_resolve_site()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
BEGIN
  IF NEW.site_id IS NULL AND NEW.operation_id IS NOT NULL THEN
    SELECT o.site_id INTO NEW.site_id FROM public.operations o
    WHERE o.company_id=NEW.company_id AND o.id=NEW.operation_id;
  END IF;
  IF NEW.site_id IS NULL AND lower(COALESCE(NEW.table_name,''))='equipment' THEN
    SELECT e.site_id INTO NEW.site_id FROM public.equipment e
    WHERE e.company_id=NEW.company_id AND e.id=NEW.record_id;
  ELSIF NEW.site_id IS NULL AND lower(COALESCE(NEW.table_name,''))='operations' THEN
    SELECT o.site_id INTO NEW.site_id FROM public.operations o
    WHERE o.company_id=NEW.company_id AND o.id=NEW.record_id;
  ELSIF NEW.site_id IS NULL AND lower(COALESCE(NEW.table_name,''))='register_definitions' THEN
    SELECT r.site_id INTO NEW.site_id FROM public.register_definitions r
    WHERE r.company_id=NEW.company_id AND r.id=NEW.record_id;
  ELSIF NEW.site_id IS NULL AND lower(COALESCE(NEW.table_name,''))='company_settings' THEN
    SELECT s.site_id INTO NEW.site_id FROM public.company_settings s
    WHERE s.company_id=NEW.company_id AND s.id::text=NEW.record_id;
  ELSIF NEW.site_id IS NULL AND lower(COALESCE(NEW.table_name,''))='qri_analyses' THEN
    SELECT a.site_id INTO NEW.site_id FROM public.qri_analyses a
    WHERE a.company_id=NEW.company_id AND a.id::text=NEW.record_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_audit_events_resolve_site ON public.audit_events;
CREATE TRIGGER trg_audit_events_resolve_site
BEFORE INSERT ON public.audit_events
FOR EACH ROW EXECUTE FUNCTION public.audit_events_resolve_site();


-- Gouvernance, profils et messagerie : accès dérivé de l'utilisateur authentifié.
ALTER TABLE public.core_account_module_access ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_account_module_access_scope ON public.core_account_module_access;
CREATE POLICY core_account_module_access_scope ON public.core_account_module_access
  FOR ALL TO elogbook_app
  USING (
    user_id=public.app_ctx('user_id')
    OR public.app_is_admin()
    OR (
      public.app_ctx('role')='structure_moderator'
      AND EXISTS (SELECT 1 FROM public.users u WHERE u.id=core_account_module_access.user_id AND public.app_same_company(u.company_id))
    )
  )
  WITH CHECK (
    public.app_is_admin()
    OR (
      public.app_ctx('role')='structure_moderator'
      AND EXISTS (SELECT 1 FROM public.users u WHERE u.id=core_account_module_access.user_id AND public.app_same_company(u.company_id))
    )
  );

ALTER TABLE public.core_private_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_private_messages_participant_read ON public.core_private_messages;
CREATE POLICY core_private_messages_participant_read ON public.core_private_messages
  FOR SELECT TO elogbook_app
  USING (sender_id=public.app_ctx('user_id') OR recipient_id=public.app_ctx('user_id'));
DROP POLICY IF EXISTS core_private_messages_sender_insert ON public.core_private_messages;
CREATE POLICY core_private_messages_sender_insert ON public.core_private_messages
  FOR INSERT TO elogbook_app
  WITH CHECK (
    sender_id=public.app_ctx('user_id')
    AND (sender_company_id IS NULL OR public.app_same_company(sender_company_id))
  );
DROP POLICY IF EXISTS core_private_messages_recipient_update ON public.core_private_messages;
CREATE POLICY core_private_messages_recipient_update ON public.core_private_messages
  FOR UPDATE TO elogbook_app
  USING (recipient_id=public.app_ctx('user_id'))
  WITH CHECK (recipient_id=public.app_ctx('user_id'));

ALTER TABLE public.core_people_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_people_profiles_visibility_scope ON public.core_people_profiles;
CREATE POLICY core_people_profiles_visibility_scope ON public.core_people_profiles
  FOR SELECT TO elogbook_app
  USING (
    user_id=public.app_ctx('user_id')
    OR (public.app_same_company(company_id) AND visibility='company')
    OR visibility='network'
  );
DROP POLICY IF EXISTS core_people_profiles_owner_write ON public.core_people_profiles;
CREATE POLICY core_people_profiles_owner_write ON public.core_people_profiles
  FOR ALL TO elogbook_app
  USING (user_id=public.app_ctx('user_id') AND public.app_same_company(company_id))
  WITH CHECK (user_id=public.app_ctx('user_id') AND public.app_same_company(company_id));

ALTER TABLE public.core_admin_audit_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS core_admin_audit_events_admin_scope ON public.core_admin_audit_events;
CREATE POLICY core_admin_audit_events_admin_scope ON public.core_admin_audit_events
  FOR ALL TO elogbook_app
  USING (public.app_is_admin())
  WITH CHECK (public.app_is_admin());

GRANT SELECT,INSERT,UPDATE,DELETE ON public.core_account_module_access TO elogbook_app;
GRANT SELECT,INSERT,UPDATE ON public.core_private_messages TO elogbook_app;
GRANT SELECT,INSERT,UPDATE ON public.core_people_profiles TO elogbook_app;
GRANT SELECT,INSERT ON public.core_admin_audit_events TO elogbook_app;
GRANT USAGE,SELECT ON SEQUENCE public.core_admin_audit_events_id_seq TO elogbook_app;


DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_private_messages_sender_company_user_fk') THEN
    ALTER TABLE public.core_private_messages
      ADD CONSTRAINT core_private_messages_sender_company_user_fk
      FOREIGN KEY(sender_company_id,sender_id) REFERENCES public.users(company_id,id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='core_private_messages_recipient_company_user_fk') THEN
    ALTER TABLE public.core_private_messages
      ADD CONSTRAINT core_private_messages_recipient_company_user_fk
      FOREIGN KEY(recipient_company_id,recipient_id) REFERENCES public.users(company_id,id);
  END IF;
END $$;


CREATE OR REPLACE FUNCTION public.core_master_data_audit_resolve_site()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
BEGIN
  IF NEW.site_id IS NULL AND NEW.category='equipment' THEN
    SELECT e.site_id INTO NEW.site_id FROM public.equipment e
    WHERE e.company_id=NEW.company_id AND e.id=NEW.record_id;
  ELSIF NEW.site_id IS NULL AND NEW.category IN ('products','batches','materials','packaging','other') THEN
    SELECT r.site_id INTO NEW.site_id FROM public.core_master_data_records r
    WHERE r.company_id=NEW.company_id AND r.id=NEW.record_id AND r.category=NEW.category;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_core_master_data_audit_resolve_site ON public.core_master_data_audit_events;
CREATE TRIGGER trg_core_master_data_audit_resolve_site
BEFORE INSERT ON public.core_master_data_audit_events
FOR EACH ROW EXECUTE FUNCTION public.core_master_data_audit_resolve_site();
