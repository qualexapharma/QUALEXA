# QUALEXA CORE — administration centrale
**Contrat V1.0.0 — 21 décembre 2026**

## Gouvernance
- Le compte QUALEXA est unique et indépendant des modules.
- Seul un compte portant le rôle CORE `global_admin` peut créer, modifier, activer, suspendre ou désactiver les comptes.
- L'administrateur global gère les organisations, structures, rôles et accès aux modules.
- Aucun module ne crée un compte. Une fiche de personne Q-NETWORK ne crée pas d'identité et ne donne aucun accès.
- L'utilisateur personnalise uniquement les champs de profil autorisés par CORE dans « Mon compte ».

## Service métier
`admin-service.js` expose les fonctions suivantes :
- Comptes : liste paginée, création, modification, changement de statut et consultation de l'audit.
- Organisations : liste, création et modification.
- Structures : liste, création et activation/désactivation.
- Rôles : lecture du catalogue des rôles autorisés.
- Habilitations : attribution explicite des modules QUALEXA.

La création de compte ne reçoit jamais de mot de passe en clair. Le repository doit créer une invitation ou un mécanisme d'activation sécurisé, puis déléguer la définition du secret au parcours d'authentification CORE.

## Contrat d'infrastructure obligatoire
Le repository injecté doit implémenter les 13 méthodes vérifiées au démarrage. Il doit :
1. Utiliser une session serveur vérifiée ; `actorId` fourni par le service est un contexte de traçabilité, pas une preuve d'autorisation.
2. Revérifier `global_admin` et les autorisations sur chaque opération.
3. Générer les identifiants et références côté serveur.
4. Vérifier l'existence et l'état de l'organisation et de la structure avant l'affectation d'un compte.
5. Refuser l'auto-attribution de privilèges, l'élévation implicite de rôles et les changements de statut du compte administrateur courant.
6. Écrire un événement d'audit immuable pour chaque création, modification, changement de statut et habilitation.
7. Garantir l'atomicité entre l'écriture métier et l'audit.
8. Retourner les secrets, mots de passe, tokens d'invitation et données sensibles uniquement par les flux dédiés, jamais dans les listes de comptes.

## Limite d'intégration
Ce contrat ne crée pas à lui seul un serveur, une base de données, une invitation, ni une session authentifiée. Aucun repository d'administration CORE persistant n'est raccordé à ce jour. Le tableau d'administration historique Q-Logbook fonctionne en mode local de développement et ne constitue pas une administration CORE centralisée exploitable en production. Le service présent refuse donc de démarrer sans repository complet et n'utilise aucun stockage local de substitution.

## Accès aux modules
Les identifiants cités dans le registre CORE à la date de rédaction comprennent `elogbook`, `devi`, `capa`, `riski`, `clean`, `qa-academy` et `network`. Cette énumération décrit les entrées actuellement connues, pas une liste fermée : toute nouvelle application doit être ajoutée au registre et aux règles d'habilitation correspondantes. Les droits métier détaillés restent gérés par les rôles et services de chaque application ; l'accès à une application n'accorde pas automatiquement un rôle métier.

## Implémentation PostgreSQL V1.1.0
Fichiers ajoutés :
- `migrations/20261221_core_admin_v1.sql` : organisations, structures, comptes CORE, rôles, habilitations, invitations et audit.
- `src/server/core/admin/postgres-admin-repository.js` : repository PostgreSQL transactionnel.
- `src/server/core/admin/http-handler.js` : routes HTTP sous `/api/core/admin/*`.
- `tests/core/admin-http-and-postgres.test.js` : contrôles d'accès HTTP, CSRF et identité serveur.

### Sécurité et invariants
- L'identité de l'administrateur est relue depuis la session serveur pour chaque opération ; l'`actorId` transmis par le service est comparé à cette session.
- Création, modifications, rôles, accès modules et audit sont écrits dans une transaction PostgreSQL.
- L'invitation est déléguée à `invitationDispatcher.enqueue(client, ...)`, qui doit écrire dans une outbox fiable dans la même transaction. Aucun mot de passe ni jeton n'est retourné à l'interface.
- Les comptes sont initialisés en `pending_activation`. Le raccordement au fournisseur d'identité doit lier `auth_subject_id`, vérifier le jeton d'invitation et faire passer le compte à `active` après acceptation.
- Les rôles `global_admin` ne sont pas attribuables depuis l'interface ordinaire. Les comptes administrateurs globaux existants sont protégés contre les modifications et changements de statut standards.
- L'audit est protégé contre UPDATE et DELETE par un trigger PostgreSQL. Les événements métier et audit sont atomiques.
- La désactivation d'une structure est refusée tant qu'elle contient des comptes actifs ou en attente d'activation.

### Raccordements qui restent obligatoires
1. Fournir le `Pool` PostgreSQL et exécuter la migration via le pipeline contrôlé.
2. Fournir `getAuthenticatedActor` adossé à une session CORE vérifiée, jamais à un rôle envoyé par le navigateur.
3. Fournir un `invitationDispatcher` qui chiffre/protège les secrets, stocke une référence d'outbox et livre l'invitation par le canal officiel.
4. Raccorder le parcours d'acceptation d'invitation à l'IdP et au lien `auth_subject_id`.
5. Monter le handler dans le serveur HTTP réel, avec protection CSRF et limitation de débit.
6. Accorder les droits SQL minimaux au rôle technique runtime et configurer les sauvegardes, la rétention et la supervision.

**Important :** la migration n'a pas été exécutée et aucun serveur PostgreSQL, IdP, dispatcher d'invitation ou routeur HTTP n'est connecté dans cette branche. Le repository est une implémentation serveur prête à intégrer, pas un backend actuellement opérationnel. Le tableau de bord reste en mode indisponible tant que ces dépendances ne sont pas injectées.


## Annuaire des utilisateurs par entreprise — ajout du 1er janvier 2027
- Le référentiel `users` reste la source d'identité canonique ; aucun compte parallèle n'est créé.
- Le dépôt expose `listCompanyAccounts`, avec filtrage SQL obligatoire sur `users.company_id`.
- L'endpoint prévu est `GET /api/core/company/users`. Le `companyId` est dérivé du contexte serveur ; aucun paramètre client ne peut choisir le tenant.
- Le dépôt revérifie la session et le rôle `company_admin` ou `global_admin`. Un administrateur d'entreprise ne peut lire que son entreprise.
- Le rôle `company_admin` est ajouté au catalogue avec `assignable=FALSE` : il doit être attribué par un processus de provisionnement contrôlé, pas depuis l'interface de gestion ordinaire.
- La rubrique Enterprise Hub affiche les utilisateurs, leur structure, leurs rôles, leurs applications et leur statut ; les données sont insérées via `textContent` et la table est adaptée aux écrans mobiles.

**Limite d'intégration :** le serveur HTTP actuellement présent (`server.js`) renvoie encore `503 CORE_API_NOT_CONFIGURED` pour les routes `/api/*`. Le handler CORE n'est pas monté et aucune session authentifiée n'est fournie à ce serveur. La migration du rôle n'est pas appliquée à Neon. L'annuaire est donc préparé côté code, mais il ne pourra afficher des comptes réels qu'après raccordement de la session serveur, du pool Neon et du handler HTTP.
