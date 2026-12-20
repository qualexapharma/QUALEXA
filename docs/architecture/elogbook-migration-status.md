# État de migration — QUALEXA vers l'architecture globale

Date de mise à jour : 20 décembre 2026  
Branche : Local-dev

## Décision de conservation

Les sources historiques style.css et les dix scripts js/*.js restent intactes. `index.html` utilise désormais `src/main.js` comme point d'entrée, lequel charge les scripts historiques via un adaptateur séquentiel. Cette bascule technique ne constitue pas une migration métier : l'application opérationnelle repose encore sur le runtime historique. Aucun script historique n'est supprimé.

## Composants modulaires présents

| Domaine | Composants | État |
|---|---|---|
| Portail | Catalogue six solutions et rendu des cartes | Catalogue disponible ; cinq solutions non opérationnelles |
| Core | Formatters, résultats, permissions, service permissions, audit, service audit, politique de signature, événement d'audit | Composants extraits ; raccordement global incomplet |
| Infrastructure | Adaptateur de base locale historique et store JSON versionné | Adaptateurs disponibles ; le store JSON est distinct du format historique |
| E-Logbook | Politique workflow, domaine équipement, archive-service, façade applicative, frontière legacy | Logique de domaine partielle ; façade non raccordée à l'interface historique |
| Intégrations | Bus d'événements et schéma d'enveloppe | Infrastructure de base ; aucun flux métier complet validé |

## Façade applicative E-Logbook

Le fichier src/solutions/elogbook/services/elogbook-application.js compose les services de validation/préparation et mutation d'équipement, l'éligibilité des actions du workflow, la création d'archives et la validation d'une restauration. Les dépendances d'accès aux données, de sauvegarde, de génération de références et d'audit sont injectées.

Les tests associés couvrent le commit d'un équipement, le rejet sans effet de bord et la création/validation d'archive. Ces tests unitaires ne démontrent pas la parité avec toutes les règles historiques ni le fonctionnement de l'interface complète.

## Fonctionnalités qui empêchent la clôture de migration

- Extraction et raccordement des vues, formulaires, dialogues, navigation et événements DOM.
- Migration complète des registres principaux et complémentaires, de leurs règles de validation et de leurs signatures.
- Migration des flux d'authentification, utilisateurs, sociétés, structures, rôles et périmètres.
- Migration complète des imports CSV, exports, paramètres, sauvegardes, restauration et pièces jointes.
- Extraction des fonctions métier restantes des dix scripts historiques avec imports explicites.
- Intégration réelle des modules DEVI, CAPA, RISKI, QA Academy et CLEAN ; le catalogue ne constitue pas une implémentation.
- Tests de non-régression sur les données historiques, tests navigateur/E2E, contrôle des permissions et vérification des parcours de bout en bout.
- Revue de sécurité et validation GMP selon l'usage prévu.

## Tests et exécution

La suite de tests Node.js est configurée dans .github/workflows/tests.yml pour les push et pull requests vers Local-dev. À la dernière vérification, aucune exécution GitHub Actions n'était retournée pour les commits concernés. Par conséquent, les nouveaux tests ne sont pas déclarés passants dans ce rapport. Aucun test navigateur/E2E n'est attesté.

## Données et sécurité

Le format local historique et les clés localStorage doivent rester compatibles. Le nouvel adaptateur JSON versionné n'est pas utilisé pour réécrire les données historiques. Aucun basculement de stockage ne doit avoir lieu sans tests de migration et de restauration sur jeux de données représentatifs.

Le stockage navigateur n'apporte pas à lui seul d'horodatage serveur, de piste d'audit inviolable, de synchronisation multi-postes ou de conformité Part 11. Les composants locaux ne doivent pas être qualifiés de système GMP validé.

## Périmètre

Développement uniquement sur Local-dev. Neon, Vercel, déploiement et authentification externe non modifiés.

## Statut final

**Migration non finalisée.** Les fondations et plusieurs services modulaires existent, mais la migration fonctionnelle intégrale et le raccordement UI ne sont pas terminés. Conserver l'application historique active jusqu'à satisfaction documentée de tous les critères de sortie.


## Mise à jour — 20 décembre 2026

### Extraction de l'adaptateur de compatibilité

- Le chargement séquentiel des scripts historiques a été déplacé de `src/main.js` vers `src/infrastructure/legacy/legacy-runtime.js`.
- La liste de chargement est centralisée et immuable ; chaque script est attendu avant le suivant.
- Le point d'entrée `src/main.js` délègue maintenant le chargement au service d'infrastructure.
- Les dix scripts historiques restent présents et inchangés. Aucun stockage, format de données, service distant ou déploiement n'a été modifié.
- Des tests ciblent l'ordre de chargement, le séquencement, l'échec de chargement et le chargement d'un script classique.

### Limites et statut

Cette étape est une extraction structurelle réelle, mais l'application métier E-Logbook utilise encore les scripts historiques via cet adaptateur. Les services déjà extraits (persistance, références, habilitations, audit, signatures, archivage, équipements et politiques de workflow) ne sont pas encore tous raccordés à l'interface. La migration fonctionnelle n'est donc pas déclarée terminée.

Le chargement historique reste volontairement en place jusqu'à l'extraction et la validation des dépendances métier et des parcours navigateur. Les modules DEVI, CAPA, RISKI, QA Academy et CLEAN restent hors du périmètre de cette phase : l'objectif est la restructuration du socle E-Logbook, pas leur développement.

**Contrôles requis avant la prochaine bascule :** exécution complète de `npm test`, vérification navigateur des parcours connexion/déconnexion, registres, équipements, opérations, signatures, audit, exports, import CSV et restauration d'archives. Aucun résultat CI n'est revendiqué tant qu'un workflow GitHub Actions n'est pas effectivement retourné.


## Correction de l'ordre de chargement — 20 décembre 2026

L'inspection de l'inventaire source a révélé que l'adaptateur chargeait les scripts 10 puis 09, alors que l'ordre contractuel historique de `index.html` est 09 puis 10. L'ordre a été corrigé dans `LEGACY_RUNTIME_SCRIPTS`. Le test d'ordre vérifie désormais la séquence complète attendue, et non uniquement l'égalité entre le résultat et la constante (ce qui ne détectait pas une séquence erronée). Le script 09 appelle `init()`; le script 10 est chargé ensuite comme dans la séquence historique documentée. Aucun fichier métier historique ni aucune donnée n'a été modifié.

**Portée de cette correction :** sécurisation du bootstrap de compatibilité. Les vues et services métier ne sont pas encore migrés intégralement ; le statut reste « migration non finalisée ».


## Extraction et raccordement du catalogue des opérations — 20 décembre 2026

- Le référentiel des structures, domaines, types d'opérations et filtres par structure a été extrait de `js/01-core.js` vers `src/solutions/elogbook/services/operation-catalog.js`.
- `src/main.js` importe désormais ce référentiel et l'injecte avant le chargement du runtime classique.
- Le socle historique consomme le référentiel modulaire lorsqu'il est disponible et conserve un fallback local pour permettre un chargement classique autonome en cas de transition.
- Les tests unitaires vérifient les départements, les huit domaines, l'unicité des types et le filtrage par structure sans mutation du catalogue.
- Cette première extraction métier raccordée ne migre pas encore les autres responsabilités de `js/01-core.js` (persistance, audit, références, navigation, pièces jointes et dialogues).

**État de cette étape :** code et tests ajoutés sur `Local-dev`. L'exécution CI n'est pas confirmée à ce stade ; les tests ne sont donc pas déclarés passants.


## Mise à jour — 20 décembre 2026 : audit de parité de la persistance locale

L'adaptateur `src/infrastructure/database/local-database.js` a été comparé au `loadDB()` et au `saveDB()` historiques. Cette comparaison a identifié des écarts concrets, corrigés dans le module parallèle :

- ajout de `db_revision` à la base vide et incrément de révision lors de chaque sauvegarde, comme dans le runtime historique ;
- migration de `settings.cleaning_validity_days` vers `settings.company_structure[*].cleaning_max_days` ;
- conversion des anciennes propriétés `cleaning_validity_days` par structure, puis suppression de l'ancienne propriété ;
- restauration de l'objet en mémoire à son état précédent lorsque l'écriture échoue ;
- conservation des clés localStorage historiques et des collections métier.

Des tests supplémentaires couvrent la migration des paramètres, les révisions et le rollback après échec de stockage. Le module reste non raccordé à l'interface : aucune donnée réelle n'a été migrée et aucun ancien comportement n'a été remplacé.

**Vérification CI du commit de code : en attente au moment de cette mise à jour.** La phase persistance ne peut pas encore être déclarée validée ; la comparaison exhaustive et les tests navigateur restent requis.


### Résultat de validation CI — 20 décembre 2026

Le commit correctif `6246beb8a5658c82116df18eceb45e9c3f43d3f6` a été vérifié par GitHub Actions : **66 tests réussis, 0 échec, 0 test ignoré** (run `50599930006`). Un premier test ajouté avait révélé que le rollback devait restaurer le dernier snapshot persisté, et non l'état en mémoire juste avant l'appel à `save`. Ce comportement a été corrigé puis vérifié. Cela valide les tests unitaires ciblés de l'adaptateur, mais ne valide ni son raccordement UI ni la migration réelle de données.


## Extraction du service d'authentification locale — 20 décembre 2026

- La politique de connexion locale (compte inconnu, compte désactivé, verrouillage temporaire, cinq tentatives erronées, expiration du verrouillage et remise à zéro après succès) a été extraite vers `src/core/authentication/local-authentication.js`.
- Le service est injecté depuis `src/main.js` avant le chargement du runtime historique.
- `js/08-authentication.js` délègue désormais la décision au service modulaire et conserve un fallback autonome pour le chargement classique historique.
- Les effets d'interface, l'audit et la sauvegarde restent dans le contrôleur historique ; aucune modification du format de mot de passe n'a été introduite.
- Tests CI du commit `8333667dc39bfe03645ffb08766782f88a9e7453` : **72/72 réussis**, 0 échec, 0 ignoré (run `50600025256`).

**Limites :** extraction de la politique de connexion uniquement. La gestion complète des sessions, le stockage sécurisé des mots de passe, le cycle de vie des comptes, les contrôles navigateur et la revue de sécurité restent à réaliser. Le service n'est pas encore une authentification GMP validée.


## Extraction du service d'habilitations — 20 décembre 2026

- Le service `src/core/permissions/permission-service.js` a été comparé aux règles de `js/09-users-permissions.js`.
- Les écarts identifiés ont été corrigés : priorité du périmètre structure, exclusion des enregistrements supprimés logiquement, règle de vérification structure avec repli sur le département et valeur par défaut des jours de nettoyage.
- Le service est injecté par `src/main.js` et consommé par `js/09-users-permissions.js`, avec fallback historique si le bootstrap modulaire n'est pas présent.
- Tests CI du commit `11acde51fd97dd8f0d0f4ad9b72798243c64634f` : **77/77 réussis**, 0 échec, 0 ignoré (run `50600132486`).

**Limites :** seules les fonctions de décision d'accès ont été raccordées. La gestion des comptes, sociétés, structures, sessions et écrans reste à migrer. Les tests unitaires ne remplacent pas les tests d'accès navigateur ni une revue de sécurité.


## Finalisation des extractions partielles — 20 décembre 2026

Les domaines suivants ont été raccordés au runtime E-Logbook historique par délégation vers les services modulaires, tout en conservant des fallbacks de compatibilité :

- **Entreprises et structures** : création d'entreprise, structures par défaut, création de structure, activation/désactivation, périmètre modérateur et blocage si la structure est encore utilisée. Service : `src/core/companies/organization-service.js`.
- **Archives** : export versionné et restauration compatible avec les archives historiques schema v3/v4 ; conservation de l'administrateur local, fusion des événements d'audit, conservation des compteurs les plus élevés, normalisation des champs historiques et exclusion du compte global admin de l'export. Service : `src/solutions/elogbook/services/archive-service.js`.
- **Équipements** : validation et construction des enregistrements déléguées au domaine modulaire, y compris les dates de suivi nettoyage saisies lors d'une modification. Service : `src/solutions/elogbook/services/equipment-domain.js`.
- **Audit** : création d'événements déléguée au service modulaire avec métadonnées d'entreprise/structure, snapshots et retour de persistance. Le chaînage SHA-256 et sa vérification restent dans le contrôleur historique.
- **Workflow** : politique modulaire raccordée aux contrôles de signature réalisation, vérification AQ, refus, correction et annulation. Les traitements métier, écritures, signatures par mot de passe et effets équipement restent dans le runtime historique.

**Preuve CI finale :** commit `1c89240b486ab22cb1f3ab3293a0706d35cff794`, workflow `50601401812` : **94 tests réussis, 0 échec, 0 ignoré**.

**Limites restantes :** les fallbacks historiques sont conservés ; la parité navigateur/E2E n'est pas démontrée. La politique d'habilitation structure continue de s'appuyer sur le service permissions raccordé. Le chaînage d'audit reste local et modifiable et ne constitue pas une piste GMP inviolable. Les services ne constituent pas une validation GMP IQ/OQ/PQ.
