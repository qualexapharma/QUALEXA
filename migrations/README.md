# E-Logbook GMP V7.8 — socle cloud (itération 4)

Cette itération raccorde l'interface V7.8 à l'authentification et à la lecture des données du backend. Elle ne raccorde pas encore les écritures métier depuis l'interface.

## Interface raccordée
- Connexion via `POST /api/login` avec identifiant et mot de passe.
- Restauration d'une session existante via `GET /api/me` au démarrage.
- Fermeture de session via `POST /api/logout`.
- Chargement des données via `GET /api/data` après connexion.
- Chargement des équipements, opérations, utilisateurs visibles, entreprises visibles et des 500 derniers événements d'audit accessibles.
- Cookie de session envoyé automatiquement avec `credentials: same-origin` ; aucun jeton d'authentification n'est stocké dans `localStorage`.
- L'interface n'injecte plus de compte `admin/adminadmin` au démarrage et ne lit plus les utilisateurs/mots de passe du stockage local pour authentifier.
- Mode consultation activé : les boutons de création, modification, signature, vérification, correction, annulation et import local sont masqués tant que leurs actions ne sont pas raccordées à l'API.

## Routes API présentes
- `GET /api/health`
- `POST /api/bootstrap` : initialisation unique de la première entreprise et du compte administrateur.
- `POST /api/login`, `GET /api/me`, `POST /api/logout`
- `GET /api/data`
- `POST /api/equipment`, `PUT /api/equipment/:id`
- `POST /api/operations`
- `POST /api/operations/:id/sign`
- `POST /api/operations/:id/reject`
- `POST /api/operations/:id/correct`
- `POST /api/operations/:id/cancel`

Les routes métier utilisent `SET LOCAL ROLE elogbook_app` et un contexte RLS propre à la session dans chaque transaction.

## Limites actuelles
- Les actions d'écriture ne sont pas encore reliées aux formulaires de l'interface ; l'interface est volontairement en consultation seule.
- Les paramètres de nettoyage, gestion des comptes, création/modification d'équipements, création d'opérations et workflow de signatures restent à raccorder.
- Les pièces jointes nécessitent une migration vers un stockage adapté (Object Storage).
- Le schéma impose actuellement une signature unique par étape et opération ; les signatures après correction ne sont pas toutes historisées dans `operation_signatures`.
- L'isolation RLS et les routes doivent encore être testées avec des données de test multi-entreprises et plusieurs rôles.
- Le projet n'a pas été déployé, initialisé (bootstrap) ni testé de bout en bout contre Neon.
- Le starter n'est pas validé GMP et ne doit pas être utilisé comme système réglementé sans qualification/validation appropriée.

## Variables d'environnement (serveur uniquement)
- `DATABASE_URL` : connexion Neon de la branche `dev-e-logbook`, jamais exposée au navigateur.
- `APP_ORIGIN` : origine exacte du frontend.
- `BOOTSTRAP_SECRET` : secret temporaire pour initialiser le premier compte ; à supprimer après initialisation.
- `NODE_ENV=production` en production.

Ne jamais mettre `DATABASE_URL` dans un fichier JavaScript client, dans `VITE_*`, `NEXT_PUBLIC_*` ou dans le dépôt Git.

## Installation / préproduction
1. `npm install`
2. Configurer les variables d'environnement côté hébergeur.
3. Déployer uniquement sur un environnement de préproduction connecté à `dev-e-logbook`.
4. Après vérification du schéma et du plan de test, appeler une seule fois `POST /api/bootstrap` avec l'en-tête `x-bootstrap-secret` et les champs `companyName`, `adminUsername`, `adminFullName`, `adminPassword`.
5. Supprimer `BOOTSTRAP_SECRET`, puis redéployer.

Ne jamais connecter cette version à la branche `production` sans demande explicite.

## Contrôles techniques de cette itération
- `node --check app.js` : réussi.
- `node --check api/index.js` : réussi.
- Aucun déploiement, aucun bootstrap et aucune donnée métier créée.
- Aucun test réel de connexion à Neon n'a été effectué dans cette itération.
Development environment – E-Logbook GMP V7.8
