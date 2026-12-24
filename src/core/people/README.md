# QUALEXA CORE — Profils et messagerie privée
**Contrat technique V1.3.0 — 21 décembre 2026**

## Statut
La couche métier `people-service.js` est présente. Le service refuse maintenant tout repository qui ne fournit pas l'intégralité des huit méthodes contractuelles. Des implémentations de repository PostgreSQL et de handler HTTP sont présentes plus loin dans ce document et dans `src/server/core/people/`. Elles constituent des composants préparatoires injectables ; elles ne sont pas montées dans un serveur HTTP authentifié et ne rendent donc pas les services opérationnels à elles seules. Ne pas remplacer cette absence par localStorage ou une base simulée.

## Contrat repository
L'adaptateur injecté dans `createCorePeopleServices` doit fournir les méthodes suivantes :

| Méthode | Entrée attendue | Responsabilité obligatoire |
|---|---|---|
| `getProfile` | `userId, companyId` | Retourner uniquement le profil autorisé |
| `updateProfile` | `userId, companyId, profile` | Valider les droits et les champs modifiables |
| `uploadAvatar` | `userId, companyId, file` | Inspecter le contenu réel, réencoder et stocker en privé |
| `listMessages` | `userId, companyId, folder, pagination` | Filtrer strictement inbox/sent et les participants |
| `sendMessage` | `senderId, senderCompanyId, recipientEmail, subject, body` | Résoudre le destinataire, vérifier les règles de contact et enregistrer message + notification dans une transaction |
| `markMessageRead` | `userId, companyId, messageId` | Vérifier que l'utilisateur est destinataire |
| `listNotifications` | `userId, companyId, pagination` | Retourner uniquement les notifications du compte |
| `markNotificationRead` | `userId, companyId, notificationId` | Vérifier la propriété avant modification |

## Règles de sécurité non négociables
1. L'identité authentifiée doit être extraite de la session/cookie/token vérifié côté serveur. Les identifiants transmis par le navigateur ne constituent jamais une preuve d'identité.
2. Le serveur revalide l'appartenance à l'organisation active et applique l'isolation multi-entreprise sur chaque requête. `companyId` transmis par la couche métier est un contexte indicatif, jamais une autorisation.
3. Un message n'est visible que par son expéditeur et son destinataire. Les listes, lectures, changements d'état et pièces jointes doivent appliquer ce contrôle côté serveur.
4. Les profils `private`, `company` et `network` sont des règles de visibilité à appliquer dans le repository avant toute restitution.
5. Les avatars sont privés par défaut : contrôle du type réel, réencodage, limite de taille, noms générés, absence d'exécution de contenu, accès signé à durée courte ou proxy authentifié.
6. L'enregistrement du message et de sa notification est atomique. Une erreur ne doit pas laisser un message sans notification ou une notification sans message.
7. Journaliser les événements de sécurité utiles sans recopier le contenu privé des messages dans les logs.
8. Protéger les routes contre CSRF selon le mécanisme de session, limiter le débit d'envoi et prévenir l'énumération des comptes par les réponses d'erreur.

## Critères d'acceptation avant activation
- Tests d'accès croisé entre deux utilisateurs et deux entreprises (lecture, inbox, sent, statut lu, notifications, avatar).
- Tests de visibilité des profils pour les trois niveaux.
- Tests de rollback transactionnel de l'envoi.
- Tests d'upload avec MIME falsifié, fichiers trop volumineux et contenu non-image.
- Tests d'expiration/révocation des accès avatar.
- Tests d'authentification absente/expirée et de CSRF.
- Revue sécurité de l'adaptateur et tests d'intégration sur environnement isolé.

## Limite actuelle
Ce document définit le contrat et les exigences ; il ne crée ni base de données, ni endpoint, ni stockage de fichiers. Le dépôt contient des composants serveur et un repository PostgreSQL préparatoires, mais aucun serveur HTTP authentifié ne les monte actuellement. Le choix et le raccordement de l'infrastructure serveur, de la session CORE et du stockage restent nécessaires avant l'activation opérationnelle.

## Adaptateur PostgreSQL serveur V1.0.0
Un repository injectable est disponible dans `src/server/core/people/postgres-people-repository.js`. Il utilise une interface compatible avec `pg.Pool`, sans imposer ni configurer un fournisseur de base de données. Le périmètre entreprise absent est stocké sous forme de chaîne vide dans la clé de profil (pour rester compatible avec une clé primaire PostgreSQL composite). Un profil doit être créé avant le dépôt d'un avatar. Le schéma se trouve dans `migrations/20261221_core_people_messaging_v1.sql`.

L'adaptateur exige explicitement :
- `getAuthenticatedActor()` adossé à une session serveur vérifiée ;
- `resolveUserByEmail(email, { client })` adossé au registre d'identités CORE ;
- `notificationWriter` du service central, capable de créer la notification sur le même client transactionnel ;
- `avatarStorage` qui inspecte/réencode les images et conserve les objets en privé.

L'adaptateur n'est pas importé par `src/main.js` et n'est pas exposé au navigateur. Il ne peut pas être activé avant intégration à un serveur HTTP authentifié. La migration SQL n'a pas été exécutée sur une base.

## Handler HTTP V1.0.0
`src/server/core/people/http-handler.js` expose un handler Web Request/Response à monter dans le serveur HTTP choisi. Routes prévues :
- `GET/PUT /api/core/people/profile`
- `POST /api/core/people/avatar` (multipart, champ `avatar`)
- `GET /api/core/people/messages/inbox` et `/sent`
- `POST /api/core/people/messages`
- `PATCH /api/core/people/messages/:id/read`
- `GET /api/core/people/notifications`
- `PATCH /api/core/people/notifications/:id/read`

Les erreurs de session sont capturées par le handler ; les corps JSON malformés et les destinataires non disponibles sont rejetés comme requêtes invalides. Le handler exige une session CORE via `getContext` et une validation CSRF via `verifyCsrf`. Il n'est volontairement pas branché sur un serveur inexistant dans ce dépôt. L'intégrateur doit limiter la taille totale des requêtes HTTP au niveau du serveur/proxy et monter ce handler derrière le middleware de session.


## Principe directeur — compte QUALEXA centralisé (V2.0.0)

**Le compte utilisateur appartient exclusivement à QUALEXA CORE.** Aucun module, y compris QUALEXA Q-NETWORK, ne constitue un compte ou un fournisseur d'identité.

- CORE est l'autorité unique pour l'identifiant, le nom, le prénom, l'adresse e-mail, l'authentification, les coordonnées personnelles, l'avatar, les préférences, les sessions, les rôles, les habilitations, les notifications et la messagerie privée.
- Un utilisateur possède un seul compte QUALEXA, quel que soit le nombre de modules auxquels il est habilité.
- Les modules consomment l'identité et les droits fournis par CORE. Ils ne créent, ne modifient et ne désactivent jamais un compte.
- Une personne référencée dans un annuaire ou une activité NETWORK est une fiche/personne métier rattachée à un compte CORE lorsqu'il existe ; cette présence ne crée pas un compte et ne confère aucun accès à NETWORK.
- NETWORK ne gère pas le profil personnel ni la messagerie privée. Il peut uniquement porter des données professionnelles propres à ses fonctionnalités (ex. fiche d'expert, candidature, participation à un groupe), liées à l'identifiant CORE et soumises aux habilitations applicables.
- La révocation d'une habilitation de module ne supprime ni le compte CORE ni les données qui relèvent d'autres modules. La désactivation du compte CORE doit être appliquée à tous les modules par le contrôle central des sessions et des droits.

### Séparation identité / profil métier

Les informations d'identité (nom, prénom, e-mail) doivent provenir du registre de comptes CORE et ne doivent pas être recopiées comme source de vérité dans les modules. Les données professionnelles complémentaires sont des extensions de profil, pas une identité alternative. Toute évolution du schéma historique `core_people_profiles` doit préserver cette règle et prévoir une migration non destructive des champs hérités.

### État d'intégration

Le retrait des écrans « Mon profil » et « Messagerie » de la navigation NETWORK est effectué en V2.7.0. Les services CORE de profil/messagerie restent conçus côté CORE, mais leur activation opérationnelle attend toujours le raccordement d'un serveur authentifié, du registre d'identités existant, du service central de notifications et du stockage privé d'avatars. Aucun stockage local de substitution n'est autorisé.

## Gouvernance du compte — création administrateur et personnalisation utilisateur (V2.1.0)

### Création et propriété du compte
- Seul l'administrateur global crée, attribue, active, suspend ou désactive un compte QUALEXA.
- Aucun parcours d'inscription autonome n'est proposé. Les modules ne créent jamais de compte.
- L'identifiant CORE, l'authentification, l'e-mail de connexion, le statut, les rôles, les habilitations et les rattachements organisationnels sont administrés par CORE.

### Espace personnel « Mon compte »
Après attribution, l'utilisateur dispose d'un espace central indépendant des modules. Il peut personnaliser les champs explicitement autorisés par CORE : téléphone, lien LinkedIn, titre professionnel, biographie, visibilité du profil, langue, fuseau horaire et avatar.
- Les nom et prénom officiels, l'identifiant, l'e-mail de connexion, le statut, les rôles, les habilitations et les organisations ne sont pas modifiables depuis cet espace par défaut.
- Toute correction d'une donnée administrée suit un processus contrôlé par l'administrateur global.
- Les préférences personnelles ne confèrent aucun droit supplémentaire.
- La liste blanche des champs modifiables doit être contrôlée côté service et revérifiée côté serveur ; masquer un champ dans l'interface ne constitue pas une autorisation.

Le profil personnel est un complément du compte administré, jamais un second compte. Les modules ne gèrent que leurs données métier propres.
