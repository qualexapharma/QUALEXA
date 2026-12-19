# État de migration — QUALEXA vers l'architecture globale

Date : 19 décembre 2026  
Branche : `Local-dev`

## Règle impérative de conservation

Les sources historiques `index.html`, `style.css` et les dix scripts `js/*.js` restent l'application de référence. Aucun ancien fichier n'a été supprimé, déplacé ou débranché. L'interface historique reste le point d'entrée actif.

## Fondations globales ajoutées

- `README.md` : présentation du dépôt et des six produits.
- `docs/architecture/qualexa-global-architecture.md` : responsabilités du Core, Portail, Solutions, Intégrations et Infrastructure.
- `docs/architecture/qualexa-migration-roadmap.md` : étapes et gates de migration.
- `src/portal/applications/solution-registry.js` : catalogue des six solutions, E-Logbook marqué version historique disponible et cinq solutions planifiées.
- `src/portal/applications/portal-bootstrap.js` : rendu DOM sécurisé du catalogue ; les solutions planifiées restent désactivées.
- `src/main.js` : exports du point d'entrée modulaire, non chargé par l'interface historique.
- `public/styles/` : styles globaux, thèmes et composants partagés.
- `src/integrations/contracts/` : règles de contrats et enveloppe JSON Schema d'événement.
- README de cadrage pour `core/`, `portal/` et `infrastructure/`.
- `tests/core/solution-registry.test.js` : tests du catalogue ajoutés.

Ces éléments établissent le squelette global et ses règles ; ils ne constituent pas encore le portail final ni une migration métier terminée.

## État des extractions E-Logbook antérieures

| Périmètre | Livrable | État |
|---|---|---|
| Utilitaires | `src/core/shared-components/formatters.js` | Extrait, non raccordé |
| Références | `src/core/document-management/reference-service.js` | Extrait, non raccordé |
| Persistance locale | `src/infrastructure/database/local-database.js` | Adaptateur parallèle, non raccordé |
| Permissions | `src/core/permissions/permission-service.js` | Extrait, non raccordé |
| Audit | `src/core/audit-trail/audit-service.js` | Service de base, non raccordé |
| Signatures | `src/core/signatures/signature-policy.js` | Politique préliminaire, non raccordée |
| Services métier | `src/solutions/elogbook/services/elogbook-service-boundary.js` | Frontière seulement ; logique métier à migrer |

## Fonctionnalités E-Logbook restant à migrer

- Interface et navigation du module.
- Gestion des équipements et référentiels.
- Registre principal et workflow complet.
- Registres complémentaires.
- Audit, signatures, utilisateurs, sociétés, structures et habilitations.
- Paramètres, imports CSV, exports, archivage et restauration.

Chaque extraction doit être comparée à son comportement historique, testée positivement et négativement, puis validée avant raccordement.

## Vérifications et limites

- Les tests Node.js existent, mais leur exécution n'est pas attestée dans cette phase.
- Aucun test navigateur, E2E ou test de non-régression complet n'est attesté.
- Le point d'entrée modulaire n'est pas relié à `index.html`.
- Le stockage local ne fournit pas une authentification serveur, un audit inviolable, une horloge serveur fiable ni une synchronisation multi-postes.
- Cette application locale ne doit pas être présentée comme un système GMP validé.

## Hors périmètre

- Neon et Vercel non modifiés.
- Aucun déploiement déclenché.
- Aucun changement des sources historiques, de leur ordre de chargement ou des données localStorage.

## Décision

**Migration non finalisée ; bascule non autorisée.** La fondation globale est créée, mais la migration fonctionnelle E-Logbook, le Core commun complet, les tests et la validation restent nécessaires. Les sources historiques doivent être conservées jusqu'à validation explicite.
