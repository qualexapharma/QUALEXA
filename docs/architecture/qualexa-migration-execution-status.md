# État de migration — QUALEXA

Dernière mise à jour : 19 décembre 2026  
Branche de travail : `Local-dev`

## Principe de migration

La migration est conduite par domaines, avec extraction des règles métier, tests unitaires,
adaptateur d'infrastructure, raccordement UI, puis tests de non-régression. Le code historique
reste intact et actif tant que la parité n'est pas démontrée et que la validation finale
n'est pas accordée. Aucun changement Neon, Vercel ou déploiement n'est inclus.

## Étape réalisée : domaine Équipements (extraction initiale)

- [x] Service métier isolé et tests ciblés ajoutés.
- [x] Écart de rôle historique corrigé (`structure_moderator`).
- [x] Exécution CI réussie sur le commit `38f927708595febc6b00372f7f5f42e12d1c3384`.
- [ ] Parité fonctionnelle exhaustive et raccordement UI toujours requis.

## Étape en cours : domaine Équipements

- [x] Extraire les constantes métier des types et statuts d'équipement.
- [x] Extraire la normalisation des champs.
- [x] Extraire les contrôles de champs obligatoires, société, structure active, périmètre,
      type, statut et unicité du code.
- [x] Extraire la construction du modèle en préservant référence et dates historiques.
- [x] Ajouter des tests unitaires Node pour les cas positifs et négatifs, y compris le rôle historique `structure_moderator`.
- [x] Ajouter un workflow GitHub Actions pour exécuter `npm test` sur les pushes et pull requests vers `Local-dev`.
- [ ] Vérifier le résultat réel du workflow GitHub Actions après son exécution.
- [ ] Comparer chaque règle à l'ensemble du comportement legacy et traiter les écarts.
- [ ] Construire l'adaptateur de persistance/audit.
- [ ] Raccorder l'interface modulaire après validation de parité.
- [ ] Exécuter les tests Node et les tests navigateur/E2E.

**Limite importante :** ce domaine est une extraction parallèle. Il n'est pas encore branché
sur l'application active. Les fonctions historiques `openEquipmentDialog` et `saveEquipment`
restent la référence d'exécution.

## Étape complémentaire : archives et restauration

- [x] Création d’un service d’archive versionné (`archive_schema_version: 2`).
- [x] Inclusion de toutes les collections : utilisateurs, entreprises, structures, équipements, opérations, audit, registres et événements complémentaires.
- [x] Conservation des compteurs opérationnels et de références ainsi que des paramètres.
- [x] Normalisation de restauration compatible avec les archives historiques où certains champs sont absents.
- [x] Tests ciblés sur l’intégrité des collections et la compatibilité ascendante.
- [ ] Comparaison et raccordement contrôlé aux fonctions historiques `getArchive` et `applyArchive`.

## Étape suivante : politique du workflow opérationnel

- [x] Extraction des décisions de signature de réalisation, vérification structure, vérification AQ.
- [x] Extraction des décisions de refus, correction, annulation et suppression logique.
- [x] Tests de permissions et de séparation des tâches ajoutés.
- [ ] Vérifier le résultat CI de cette nouvelle suite.
- [ ] Comparer les décisions à tous les chemins UI historiques et raccorder après parité.

## Contrôle de cohérence découvert

Le premier extrait du domaine Équipements utilisait un nom de rôle (`qa_moderator`) différent du rôle historique (`structure_moderator`). Ce décalage a été corrigé et un test de non-régression ciblé a été ajouté. Cela confirme pourquoi le raccordement global doit attendre les tests de parité.

## Séquence globale restante

1. Core : identité locale, utilisateurs, habilitations, sociétés, structures, audit, signatures,
   notifications et documents.
2. Q-Logbook : équipements, opérations/workflow, registres complémentaires, imports/exports,
   archives/restauration, pages et composants.
3. Infrastructure : stockage local versionné, sauvegarde/restauration, journalisation et contrats.
4. Portail : navigation, tableau de bord, catalogue des six solutions et paramètres.
5. Intégrations : contrats et événements inter-solutions.
6. Tests : unitaires, intégration, sécurité, migration de données, navigateur et non-régression.
7. Cutover : uniquement après comparaison documentée, validation complète et autorisation explicite.

## Résultats CI

Le premier workflow `QUALEXA automated tests` a été exécuté par GitHub Actions et a échoué sur `npm test`. Le détail de l’échec doit être diagnostiqué avant de considérer les tests comme validés. Le workflow est conservé pour rendre les prochaines corrections vérifiables.

## État de sécurité

- Les fichiers historiques ne sont ni supprimés ni débranchés.
- `index.html` utilise `src/main.js` comme point d’entrée ; celui-ci charge encore les scripts historiques Q-Logbook comme runtime de compatibilité.
- Aucun accès Neon/Vercel et aucun déploiement.
- L'application locale historique ne constitue pas à elle seule un système GMP validé.


## Mise à jour — 20 décembre 2026 : persistance locale

Une revue comparative de l'adaptateur local a permis de corriger trois écarts avec le runtime historique : forme cible des paramètres de validité de nettoyage, gestion de `db_revision` et rollback en cas d'échec d'écriture. Des tests de régression correspondants ont été ajoutés. Le module demeure parallèle et non raccordé à l'interface ; le résultat du workflow GitHub Actions associé doit être confirmé avant de valider cette étape.


### Mise à jour — validation de la persistance locale

L'adaptateur local a été corrigé pour restaurer le dernier snapshot persisté après échec d'écriture. Le workflow GitHub Actions du commit `6246beb8a5658c82116df18eceb45e9c3f43d3f6` est terminé avec succès : 66 tests réussis, 0 échec. Cette preuve couvre la suite Node, pas encore les tests navigateur ni la parité fonctionnelle exhaustive.


### Mise à jour — authentification locale

La politique de connexion a été extraite dans un module ES et raccordée au script historique par injection depuis le point d'entrée. Le fallback historique reste disponible. Les tests de connexion (compte inconnu/désactivé, verrouillage, expiration et succès) sont passés dans GitHub Actions : 72/72. Le stockage des mots de passe et le cycle de vie complet des sessions ne sont pas encore migrés ni validés.


### Mise à jour — habilitations raccordées

Le service modulaire d'habilitations a été raccordé au script historique après correction des écarts de périmètre identifiés par comparaison. Le workflow du commit `11acde51fd97dd8f0d0f4ad9b72798243c64634f` est réussi : 77/77 tests. La gestion des utilisateurs, sociétés, structures et sessions reste à migrer.


## Mise à jour — 20 décembre 2026 : raccordement des services partiellement extraits

- Entreprises/structures : service modulaire raccordé aux mutations de l'interface historique ; validations de périmètre et d'usage des structures renforcées.
- Archives : export/restauration délégués au service versionné, avec compatibilité v3/v4 et préservation de l'administrateur local, des audits et des compteurs.
- Équipements : validation et construction des enregistrements raccordées au domaine modulaire.
- Audit : création des événements raccordée au service modulaire ; chaîne SHA-256 conservée dans le runtime historique.
- Workflow : contrôles de signature réalisation/AQ, refus, correction et annulation délégués à la politique modulaire.

CI du commit `1c89240b486ab22cb1f3ab3293a0706d35cff794` : run `50601401812`, **94/94 tests réussis**.

Les tests restent unitaires Node. Les tests navigateur/E2E, la revue de sécurité, la validation GMP et le retrait progressif des fallbacks ne sont pas encore réalisés.


## Clarification du périmètre — portail QUALEXA

L'objectif de la phase actuelle n'est pas de réécrire intégralement Q-Logbook. Il est de disposer d'une plateforme QUALEXA cohérente dont le portail principal donne accès aux solutions métier indépendantes.

- Le portail public présente QUALEXA, ses activités et son catalogue de solutions.
- Après authentification locale, l'espace QUALEXA présente les six solutions : Q-Logbook, DEVI, CAPA, RISKI, QA Academy et CLEAN.
- Q-Logbook est la solution actuellement disponible ; les autres solutions restent affichées comme projets/en préparation et ne doivent pas être présentées comme opérationnelles.
- Le runtime Q-Logbook historique est conservé comme moteur de compatibilité. Sa refactorisation interne exhaustive n'est pas une condition préalable à la mise en place du portail.
- Les comptes, mots de passe et habilitations restent administrés en interne par QUALEXA.
- Cette phase reste locale : aucun changement Neon, Vercel ou déploiement volontaire.

### Ajustements du catalogue — 20 décembre 2026

- Ajout de QUALEXA Q-CLEAN au catalogue public, en complément des cinq solutions déjà présentées.
- Ajout de la description CLEAN en français et en anglais.
- Correction de l'affichage de la version de référence dans l'écran de connexion : 9.3.
- Ces ajustements ne modifient pas le moteur métier Q-Logbook.


## Mise à jour — 22 décembre 2026 : fondation CORE Neon Local-dev

- Une sauvegarde Neon de la branche `Local-dev` a été créée avant modification : `backup-local-dev-before-core-2026-12-22`.
- Migration additive `migrations/20261222_core_legacy_identity_foundation.sql` enregistrée dans GitHub.
- Migration testée avec succès sur une branche Neon temporaire issue de `Local-dev`, puis appliquée à Neon `Local-dev`.
- Les tables historiques `users`, `companies` et `structures` restent les référentiels canoniques. Aucune table parallèle `core_accounts`, `core_admin_organizations` ou `core_admin_structures` n'a été créée.
- Ajout de l'email nullable aux utilisateurs (sans remplissage automatique), catalogue des rôles, rôles complémentaires, habilitations modules, audit d'administration, profils, messagerie privée et notifications.
- Contrôle après migration sur la branche de test : 5 utilisateurs, 2 entreprises, 12 structures, 6 rôles CORE. Les données métier historiques n'ont pas été modifiées.

### Limites et prochaines actions obligatoires

- Le dépôt `src/server/core/admin/postgres-admin-repository.js` attend encore les tables parallèles `core_accounts`, `core_admin_organizations` et `core_admin_structures`. Il doit être adapté aux référentiels historiques avant activation du service d'administration ; la migration existante `20261221_core_admin_v1.sql` ne doit pas être appliquée.
- Le repository profils/messagerie doit être aligné sur les nouvelles clés et le service de notifications doit être implémenté côté serveur.
- Les tables métier et adaptateurs propres à DEVI, CAPA, RISKI, CLEAN, QA Academy et NETWORK restent à concevoir et migrer par domaine.
- Aucun changement n'a été fait sur la branche Neon `production`, ni sur Vercel.


## 22 décembre 2026 — Adaptation du repository administratif CORE

Le repository PostgreSQL administratif a été réaligné sur les tables canoniques déjà présentes dans Neon Local-dev :

- comptes lus et mis à jour via `users` ;
- organisations via `companies` ;
- structures via `structures` ;
- rôles via `core_user_roles` et `core_role_catalog` ;
- habilitations via `core_account_module_access.user_id` ;
- audit via `core_admin_audit_events`.

Aucune table parallèle de comptes, organisations ou structures n'est utilisée par ce repository.

**Limite volontaire de sécurité :** la création d'un compte est explicitement indisponible tant qu'un vrai mécanisme de provisionnement d'identité/invitation n'est pas raccordé. La colonne historique `users.password_hash` est obligatoire ; le repository ne crée donc ni compte fictif ni hash factice. Les statuts historiques `users.active` ne distinguent pas encore « suspendu » de « désactivé ».

Le handler HTTP classe cette indisponibilité en HTTP 503. Les tests du repository ont été réalignés sur ce contrat. La suite complète a ensuite été exécutée dans GitHub Actions : **344 tests réussis, 0 échec** (run 1016, commit de test `34fe7a4`). Le contrôle de syntaxe JavaScript a également réussi. Le run précédent avait révélé trois assertions de tests devenues obsolètes (version NETWORK, clé de cache Q-ACADEMIE et périmètre CAPA) ainsi qu'un défaut réel : le service People ne prenait pas en charge le contexte de session asynchrone fourni par son handler HTTP. Ce dernier a été corrigé en rendant la résolution du contexte asynchrone.

Commits :
- repository administratif : `751887c`, puis ajustement rôle historique `24f99a2` ;
- handler HTTP : `a29a038` ;
- tests : `b3404eb`, correction fixture `eb092d5`.

Aucun changement Neon supplémentaire et aucun déploiement Vercel n'ont été réalisés pendant cette étape.


Correctif complémentaire CORE People :
- `src/core/people/people-service.js` attend désormais le contexte d'authentification, qu'il soit synchrone ou asynchrone. Cela corrige le refus HTTP 401 constaté dans le test de routage de la messagerie.
- Commit : `717042d`.

Validation CI finale :
- Workflow GitHub Actions `QUALEXA automated tests`, run **1016**.
- Contrôle syntaxe : réussi.
- Tests Node : **344 / 344 réussis**.
- Commit testé : `34fe7a48b40988f2e24e43b1bb13ca0bcc6ae02b`.
