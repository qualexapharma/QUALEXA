# Inventaire technique et dépendances — migration Q-Logbook v9.30

Date de référence : 19 décembre 2026  
Branche : `Local-dev`  
Commit de référence inspecté : `ec1db4ee1fb4392ffb64774c0ddcfb9d3af95cdc`

## 1. Règle de conservation

Les fichiers historiques restent inchangés et continuent de constituer l'application de référence. Ce document prépare leur extraction progressive. Il ne réalise aucun basculement de l'application et ne modifie ni les données locales ni les intégrations.

## 2. Inventaire des sources historiques

| Source | Responsabilités et fonctions principales | Destination cible |
|---|---|---|
| `index.html` | Structure de toutes les vues, formulaires, dialogues, boutons et attributs d'événements | `src/portal/` et `src/solutions/elogbook/pages/` |
| `style.css` | Styles globaux, portail, navigation, composants et pages métier | `src/portal/` et `src/solutions/elogbook/styles/` |
| `js/01-core.js` | DOM (`$`, `bindElement`), catalogues métier, état `db`, stockage local, migration des données, références, audit, navigation, dialogues de conseil | `src/core/`, `src/solutions/elogbook/services/`, `src/portal/` |
| `js/02-landing.js` | Langue, textes et préférences de la page d'accueil | `src/portal/` |
| `js/03-supplementary-registers.js` | Configuration, affichage, événements, signatures, déclarations, détails et exports des registres complémentaires | `src/solutions/elogbook/modules/` |
| `js/04-app-dashboard-equipment.js` | Initialisation de l'interface, en-tête utilisateur, rafraîchissement, tableau de bord, équipements, recherche et registre principal | `src/solutions/elogbook/pages/` et `components/` |
| `js/05-audit.js` | Présentation, filtrage, comparaison et détails de l'audit trail | `src/core/audit-trail/` |
| `js/06-operations-workflow.js` | Création/modification des équipements et opérations, fin d'opération, signatures, annulation, vérification, suppression logique et détails | `src/solutions/elogbook/modules/` et `src/core/signatures/` |
| `js/07-exports-settings.js` | Archives JSON, CSV, ZIP, PDF, import/restauration et paramètres de nettoyage | `src/solutions/elogbook/services/` et `src/infrastructure/backup/` |
| `js/08-authentication.js` | Connexion et déconnexion locales | `src/core/authentication/` |
| `js/09-users-permissions.js` | Rôles, périmètres, utilisateurs, entreprises, structures, paramètres et initialisation finale | `src/core/users/`, `permissions/`, `companies/`, `structures/` |
| `js/10-csv-import.js` | Lecture, analyse, prévisualisation, validation et import CSV | `src/solutions/elogbook/services/` |

## 3. Dépendances entre scripts

L'ordre de chargement actuel dans `index.html` est contractuel tant que l'application historique est utilisée :

1. `01-core.js`
2. `02-landing.js`
3. `03-supplementary-registers.js`
4. `04-app-dashboard-equipment.js`
5. `05-audit.js`
6. `06-operations-workflow.js`
7. `07-exports-settings.js`
8. `08-authentication.js`
9. `09-users-permissions.js`
10. `10-csv-import.js`

Le démarrage `init()` est appelé à la fin de `09-users-permissions.js`. Toute réorganisation de cet ordre avant extraction des dépendances pourrait provoquer une initialisation incomplète.

### Graphe de dépendances fonctionnelles observé

| Source | Dépendances principales |
|---|---|
| `02-landing.js` | DOM et utilitaires globaux du Core ; éléments de l'écran d'accueil |
| `03-supplementary-registers.js` | `db`, `currentUser`, `$`, `esc`, `fmt`, références lisibles, droits, signatures, audit, sauvegarde et navigation |
| `04-app-dashboard-equipment.js` | `db`, `currentUser`, DOM, droits, fonctions de nettoyage, données et fonctions de rendu des registres |
| `05-audit.js` | `db`, `currentUser`, `$`, `esc`, `fmt`, `readableIdFor`, `auditRecordReference`, fonctions de périmètre |
| `06-operations-workflow.js` | `db`, `currentUser`, `activeEntry`, `signatureAction`, stockage, audit, références, droits, catalogues, rendu et formulaires |
| `07-exports-settings.js` | `db`, `currentUser`, droits, audit, utilitaires CSV/formatage, paramètres et import/export |
| `08-authentication.js` | `db`, `currentUser`, DOM, stockage, fonctions de navigation et rafraîchissement |
| `09-users-permissions.js` | `db`, `currentUser`, DOM, références, audit, stockage, fonctions de rendu et règles de périmètre |
| `10-csv-import.js` | `db`, `currentUser`, équipements, structures, droits, audit, stockage, références, fonctions de formatage et workflow |

Cette matrice est une analyse statique initiale des références visibles dans les sources. Elle ne remplace pas le traçage d'exécution ni les tests navigateur.

## 4. État partagé à isoler

Les principaux objets et services partagés identifiés sont :

- État métier : `db`, `currentUser`, `activeEntry`, `signatureAction`.
- Mode et persistance : `currentMode`, `LOCAL_KEY`, `loadDB()`, `saveDB()`.
- Références : compteurs d'opérations, compteurs de références lisibles et fonctions d'affectation.
- Traçabilité : `audit()`, `db.audit_events` et fonctions de présentation de l'audit.
- Habilitations : `isAdmin()`, `isQA()`, `isVerifier()`, `isModerator()`, `canSeeEntry()`, `canSeeEquipment()`, `canVerifyStructure()`, etc.
- Interface : `$`, `$all`, `$$`, `esc()`, `fmt()`, `toast()`, fonctions de navigation et de rafraîchissement.

Le stockage actuel utilise la clé `elogbook_local_gmp_v3`, avec lecture de clés historiques v2/v1. Le schéma contient notamment `users`, `equipment`, `entries`, `audit_events`, `operation_counters`, `reference_counters`, `settings`, `companies`, `structures`, `registers` et `operation_events`.

## 5. Contraintes de migration JavaScript

- Les dix scripts sont actuellement chargés comme scripts classiques, dans un ordre précis.
- Les déclarations globales et les fonctions sont utilisées par plusieurs fichiers et par l'interface HTML.
- Les modules ES isolent leurs variables : une fonction ou une constante n'est pas automatiquement disponible dans les autres modules ni dans les gestionnaires HTML en ligne.
- Le passage aux modules ES doit donc introduire des exports/imports explicites et une façade de compatibilité contrôlée pour les points encore utilisés par l'ancien code.
- Il faut éviter de redéclarer des identifiants globaux existants dans le même environnement.
- Le stockage local et le format de données doivent rester compatibles pendant la migration ; aucune migration de données destructive n'est admise.

## 6. Découpage cible proposé pour le Core

| Nouveau fichier cible | Responsabilité à extraire |
|---|---|
| `src/core/shared-components/dom.js` | Accès DOM et écouteurs sécurisés |
| `src/core/shared-components/formatters.js` | Échappement HTML et formatage date/heure |
| `src/core/companies/company-context.js` | Contexte et résolution des entreprises |
| `src/core/structures/structure-context.js` | Structures, départements et correspondances |
| `src/core/users/user-context.js` | Utilisateur courant et données de compte |
| `src/core/permissions/permission-service.js` | Contrôles de rôles et périmètres d'accès |
| `src/core/audit-trail/audit-service.js` | Création et normalisation des événements d'audit |
| `src/core/signatures/signature-service.js` | Contrats de signature et identité du signataire |
| `src/core/document-management/reference-service.js` | Références lisibles et compteurs |
| `src/infrastructure/database/local-database.js` | Adaptateur localStorage, chargement, sauvegarde et compatibilité de schéma |

Ce découpage est une cible de conception. Les responsabilités seront séparées seulement après vérification des dépendances réelles de chaque fonction.

## 7. Ordre d'extraction retenu

1. **Utilitaires purs** : DOM, échappement et formatage, avec tests unitaires.
2. **Références** : compteurs et identifiants lisibles, en conservant exactement les formats existants.
3. **Persistance** : adaptateur local avec tests de lecture, sauvegarde, migration v1/v2 et données incomplètes.
4. **Contexte et habilitations** : rôles, entreprises, structures et périmètres.
5. **Audit et signatures** : événements et règles d'attribution.
6. **Services métier Q-Logbook** : équipements, opérations, registres et exports.
7. **Interface et portail** : vues et navigation.

Les fonctions ayant des effets de bord ou des dépendances importantes ne sont pas déplacées avant l'établissement de leurs contrats et de leurs tests.

## 8. Critères de sortie de chaque extraction

Une extraction ne peut être déclarée terminée que si :

- le code cible est présent dans le bon répertoire ;
- les entrées, sorties et dépendances sont explicites ;
- les tests unitaires couvrent les cas nominaux, limites et erreurs ;
- les règles d'accès et transitions de workflow sont comparées à la référence ;
- les données existantes sont conservées et relues sans perte ;
- le parcours navigateur concerné est vérifié ;
- l'ancienne implémentation reste disponible jusqu'à validation documentée ;
- le statut est consigné : non commencé, en cours, vérifié ou validé.

## 9. Hors périmètre

Aucune modification de Neon, Vercel, authentification externe, synchronisation cloud ou déploiement n'est incluse. Le mode local historique reste indépendant et inchangé.
