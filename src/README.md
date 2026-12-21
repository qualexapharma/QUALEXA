# QUALEXA — architecture modulaire

Cette arborescence porte la future plateforme QUALEXA et ses six solutions métier indépendantes, au même niveau : Q-Logbook, DEVI, CAPA, RISKI, QA Academy et CLEAN.

## Couches
- `core/` : identité interne, utilisateurs, permissions, sociétés, structures, notifications, audit, signatures et composants communs.
- `portal/` : catalogue, navigation et vues transversales. Le catalogue des six solutions est initialisé ; il n'est pas encore branché à l'interface historique.
- `solutions/` : code métier propre à chaque solution.
- `integrations/` : contrats versionnés et échanges entre solutions.
- `infrastructure/` : adaptateurs techniques, stockage, sauvegarde et synchronisation.
- `public/` : ressources et styles partagés.
- `tests/` et `docs/` : vérification, spécifications et validation.

## État de migration
Les fondations globales et plusieurs extractions préliminaires sont présentes. Les modules ne sont pas encore raccordés à l'application historique. L'Q-Logbook historique reste actif et constitue la référence de comparaison.

Les fichiers `.gitkeep` maintiennent les répertoires encore vides. Un fichier de structure ou une interface de service ne signifie pas que la fonctionnalité métier est migrée.

## Règles
- Aucun ancien fichier Q-Logbook ne sera supprimé, déplacé ou débranché avant migration, comparaison, tests et validation explicite.
- Les solutions planifiées ne sont pas activées dans le portail.
- Les comptes et habilitations restent sous contrôle de l'administration QUALEXA ; aucun fournisseur cloud ne doit imposer son système d'identité.
- Neon, Vercel et le déploiement restent hors périmètre de cette phase.
