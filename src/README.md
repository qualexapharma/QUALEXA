# QUALEXA — architecture modulaire

Cette arborescence prépare le socle commun et les six solutions métier. Elle ne modifie pas le fonctionnement actuel de l'application E-Logbook v9.30.

## Solutions au même niveau
- E-Logbook
- DEVI
- CAPA
- RISKI
- QA Academy
- CLEAN

## Principes
- `core/` : services transverses (identités, habilitations, signatures, audit, structures).
- `portal/` : portail et navigation commune.
- `solutions/` : code métier isolé par solution.
- `integrations/` : contrats et échanges entre solutions.
- `infrastructure/` : adaptateurs techniques pour base de données, stockage, synchronisation et sauvegarde.
- `tests/` et `docs/` : vérification et documentation.

Les fichiers `.gitkeep` maintiennent les répertoires vides dans Git. Aucun module n'est encore implémenté. L'intégration Neon/Vercel est volontairement exclue à ce stade.
