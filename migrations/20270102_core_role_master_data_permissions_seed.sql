-- QUALEXA CORE — initialisation de la matrice des habilitations par entreprise.
-- Les mêmes règles initiales sont appliquées aux entreprises actives existantes.
-- Chaque entreprise conserve ensuite sa propre matrice, modifiable indépendamment.
-- Les nouvelles entreprises ne reçoivent pas automatiquement ces droits.
-- Les permissions individuelles explicites restent prioritaires dans l'API.

INSERT INTO public.core_role_master_data_permissions
  (company_id, role_code, category, can_create, can_update, updated_by, updated_at)
SELECT
  c.id,
  rules.role_code,
  categories.category,
  rules.can_create,
  rules.can_update,
  NULL,
  NOW()
FROM public.companies c
CROSS JOIN (
  VALUES
    ('collaborator', FALSE, TRUE),
    ('devi_investigator', FALSE, FALSE),
    ('devi_lead_investigator', TRUE, TRUE),
    ('quality_assurance', TRUE, TRUE),
    ('structure_moderator', TRUE, TRUE),
    ('structure_verifier', TRUE, TRUE)
) AS rules(role_code, can_create, can_update)
CROSS JOIN (
  VALUES
    ('equipment'),
    ('products'),
    ('batches'),
    ('materials'),
    ('packaging'),
    ('other')
) AS categories(category)
WHERE c.active = TRUE
  AND EXISTS (
    SELECT 1
    FROM public.core_role_catalog rc
    WHERE rc.code = rules.role_code
      AND rc.assignable = TRUE
  )
ON CONFLICT (company_id, role_code, category)
DO UPDATE SET
  can_create = EXCLUDED.can_create,
  can_update = EXCLUDED.can_update,
  updated_by = NULL,
  updated_at = NOW();
