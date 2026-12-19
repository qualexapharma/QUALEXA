# État de migration — QUALEXA E-Logbook

Date : 19 décembre 2026  
Branche : `Local-dev`

## Règle impérative de conservation

Les sources historiques `index.html`, `style.css` et les dix scripts `js/*.js` restent l'application de référence. Aucun de ces fichiers n'a été supprimé, déplacé ou modifié pendant cette phase. La nouvelle architecture est parallèle et non raccordée à l'écran de production local.

## Avancement des étapes 1 à 6

| Étape | Périmètre | Livrable actuel | État |
|---|---|---|---|
| 1 | Utilitaires partagés | `src/core/shared-components/formatters.js` : échappement HTML et formatage date/heure | Extrait, non raccordé |
| 2 | Références | `src/core/document-management/reference-service.js` : compteurs mensuels, références lisibles, codes opération | Extrait, non raccordé |
| 3 | Persistance | `src/infrastructure/database/local-database.js` : lecture v3/v2/v1, normalisation et sauvegarde localStorage | Adaptateur parallèle, non raccordé |
| 4 | Utilisateurs et habilitations | `src/core/permissions/permission-service.js` : rôles, périmètres entreprise/structure, visibilité et vérification structure | Extrait, non raccordé |
| 5 | Audit et signatures | `src/core/audit-trail/audit-service.js` et `src/core/signatures/signature-policy.js` | Services de base extraits, non raccordés |
| 6 | Services métier E-Logbook | `src/solutions/elogbook/services/elogbook-service-boundary.js` : frontière de dépendances pour équipements, opérations, registres et exports | Frontière créée ; extraction métier détaillée à poursuivre |

## Tests créés

- `tests/core/migration-services.test.js`
- `package.json` configure les modules ES et la commande `npm test` avec le test runner natif Node.js.

Le fichier de tests couvre les formatters, références, chargement de données historiques, permissions, audit et éligibilité de signature.

### Contrôle effectué dans cette phase

- Analyse syntaxique des sept modules source et du fichier de tests : aucune erreur de syntaxe détectée par le parseur JavaScript de l'environnement d'exécution.
- Vérification des SHA GitHub des douze sources historiques : leurs empreintes sont identiques à celles relevées au début de cette phase.
- Les tests unitaires Node.js n'ont pas encore été exécutés dans un runtime Node ; le contrôle syntaxique ne constitue pas une exécution des tests.
- Aucun test navigateur, test E2E ou test de non-régression complet n'a été réalisé.

## Points de vigilance avant raccordement

1. Comparer chaque fonction extraite avec sa fonction historique, y compris les cas limites et les effets de bord.
2. Tester la lecture d'archives réelles v1/v2/v3 sur des copies de données, sans jamais utiliser les données utilisateur comme jeu de test.
3. Vérifier l'ordre des compteurs et l'absence de doublons de références.
4. Vérifier les permissions par rôle, entreprise et structure, y compris les refus d'accès.
5. Comparer le circuit de signature aux contrôles réellement exécutés par `openSignature` et `submitSignature` dans l'ancien workflow avant de considérer la politique comme équivalente.
6. Migrer séparément les services métier équipements, opérations, registres complémentaires, imports/exports et restauration d'archives.
7. N'ajouter les imports dans le point d'entrée qu'après tests automatisés et parcours navigateur documentés.

## Non modifié / hors périmètre

- Les scripts historiques et leur ordre de chargement.
- `index.html` et `style.css`.
- Les données localStorage des utilisateurs.
- Neon, Vercel, synchronisation cloud et authentification externe.
- Le site publié et tout processus de déploiement.

## Décision de migration

**Aucune bascule n'est autorisée à ce stade.** Les nouveaux modules sont une extraction parallèle en cours. La version historique demeure la seule version active tant que les équivalences, tests et validations ne sont pas documentés.
