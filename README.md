# QUALEXA

**QUALEXA 10.04** — écosystème modulaire de solutions numériques dédiées à l’industrie pharmaceutique.

QUALEXA réunit des applications spécialisées, autonomes dans leur périmètre et interconnectables selon les besoins de chaque établissement. Le catalogue est évolutif : de nouvelles applications, familles de solutions et capacités transversales peuvent être ajoutées sans imposer un nombre prédéfini de modules.

## Positionnement et composition

Chaque organisation peut :
- utiliser une application individuellement ;
- associer plusieurs applications pour couvrir un processus ;
- étendre progressivement son environnement vers un écosystème plus large.

L'utilisation d'une application ne dépend pas de l'activation des autres. Les échanges entre applications sont réalisés lorsque leur finalité, les droits d'accès et les contrats d'intégration le permettent.

## Domaines de l’écosystème

Les domaines ci-dessous décrivent l'organisation fonctionnelle actuelle et ne constituent pas une liste fermée :

- **QUALEXA eQMS** : solutions de management de la qualité, notamment Q-LOGBOOK, Q-DEVI, Q-CAPA, Q-RISKI et les capacités documentaires associées.
- **QUALEXA PHARMA OPERATIONS** : solutions destinées aux activités opérationnelles pharmaceutiques, notamment production, laboratoire, nettoyage, maintenance et gestion des stocks.
- **QUALEXA CORE** : identité centrale, comptes, organisations, structures, rôles, habilitations et services transversaux.
- **QUALEXA AI** : capacités d'assistance et d'intelligence artificielle contrôlées.
- **QUALEXA SPACE** : environnement central d'accès, de navigation et de pilotage.
- **QUALEXA ACADEMIE** : formation et développement des compétences.
- **QUALEXA NETWORK** : réseau professionnel et collaboration.

Ces domaines peuvent évoluer, être complétés ou accueillir de nouvelles applications. Les appellations fonctionnelles ne signifient pas que toutes les capacités sont déjà implémentées.

## Principe d’interconnexion

Les applications conservent leur identité, leur interface et leur périmètre métier. Elles peuvent partager, lorsque cela est pertinent et autorisé, des identités, référentiels et informations nécessaires à la continuité des processus.

Exemple cible : une anomalie issue d'une opération Q-LOGBOOK peut être reliée à un dossier Q-DEVI ; l'investigation peut conduire à une action CAPA, à une évaluation Q-RISKI, à une mise à jour documentaire ou à un besoin de formation QUALEXA ACADEMIE.

Cet exemple décrit une continuité cible. Il ne signifie pas que tous les raccordements sont actifs. Une intégration n'est considérée opérationnelle que lorsque ses contrats, adaptateurs, contrôles d'accès, mécanismes de persistance, tests et preuves de fonctionnement sont effectivement disponibles.

## Doctrine produit et technique

1. Chaque application apporte une valeur autonome.
2. Le catalogue et l'architecture restent extensibles, sans nombre maximal ou liste figée de modules.
3. Les données faisant autorité restent dans leur domaine propriétaire ; les échanges utilisent des contrats explicites.
4. Les identités et habilitations relèvent de QUALEXA CORE ; aucun module métier ne crée de compte autonome.
5. Les échanges sont sécurisés, autorisés, minimisés et traçables.
6. Les fonctions disponibles, expérimentales, locales, planifiées et cibles sont distinguées sans ambiguïté.
7. Aucun niveau de conformité ou de validation GMP/GxP/Part 11 n'est revendiqué sans processus formel et preuves approuvées.

## Portail et état du dépôt

La branche de travail documentée est `Local-dev`. Le point d'entrée `index.html` charge `src/main.js`. Le portail initialise son catalogue à partir du registre de solutions et conserve Q-LOGBOOK historique comme runtime de compatibilité. Le nombre et la composition du catalogue peuvent évoluer ; le registre du code constitue la référence pour les entrées effectivement déclarées.

Les runtimes historiques et les services extraits coexistent pendant la migration. La présence d'un dossier, d'un contrat, d'un écran ou d'un repository préparatoire ne prouve pas qu'une fonctionnalité est intégrée au parcours utilisateur ou exploitable en environnement réel.

### État de développement

- La persistance de plusieurs parcours reste locale au navigateur en développement ; elle n'est pas synchronisée entre postes.
- Q-RISKI utilise actuellement un adaptateur local navigateur dans le parcours de développement. Les migrations SQL versionnées ne sont pas réputées exécutées tant qu'une preuve d'exécution contrôlée n'existe pas.
- Les services serveur CORE et les repositories PostgreSQL présents dans le dépôt nécessitent encore leur raccordement à un serveur authentifié et à leurs dépendances d'infrastructure.
- Les tests automatisés Node couvrent des services et invariants ciblés ; ils ne remplacent pas une recette navigateur complète, une revue de sécurité ou une validation réglementaire.
- Les anciennes implémentations ne doivent pas être supprimées ou débranchées avant comparaison, tests de non-régression et validation explicite.

Neon, Vercel, les migrations de base de données et tout déploiement restent gelés pendant cette phase, sauf autorisation explicite. Les exécutions automatiques de workflows GitHub ne constituent pas une mise en production.

### Newsletter du portail

- Le formulaire public utilise les fonctions serveur Vercel `api/newsletter/subscribe.js` et `api/newsletter/unsubscribe.js` ; les adresses ne sont jamais écrites depuis le navigateur directement dans PostgreSQL.
- La table `public.newsletter_subscribers` est créée sur la branche Neon `Local-dev`. Elle conserve l'adresse normalisée, le consentement, le statut et un condensat du jeton de désinscription.
- La variable sensible `DATABASE_URL` est configurée dans Vercel pour l'environnement Preview associé à la branche Git `Local-dev`. Un nouveau déploiement Preview est nécessaire pour que cette configuration et les nouvelles fonctions API soient disponibles.
- Le portail publié comme site statique GitHub Pages ne peut pas exécuter ces fonctions API ; l'inscription réelle doit passer par le déploiement Vercel raccordé.
- L'inscription enregistre le consentement explicite. Aucun envoi de campagne ou d'e-mail de confirmation n'est activé par cette fonctionnalité.

## Version applicative

La version applicative de référence est **QUALEXA 10.04** pour l'écosystème et ses applications. Les anciennes numérotations propres aux modules sont conservées dans les historiques et changelogs ; elles ne remplacent pas la version applicative de référence. Les versions de schéma, d'archives, de contrats et de composants restent indépendantes.

## Q-LOGBOOK — précision sur les registres de stock

Les mouvements des registres de réactifs et de pièces de rechange sont déclarés directement dans le registre, avec désignation, référence/lot, unité, type de mouvement, quantité et justification. La création préalable d'un article n'est pas une condition générale de déclaration directe. Lorsqu'un article de référence existe et est utilisé par le parcours concerné, son unité de gestion est reprise selon les règles du registre. Le stock est calculé à partir du stock initial et des mouvements vérifiés AQ ; les brouillons et mouvements en attente ne sont pas comptabilisés. Les sorties sont contrôlées par rapport au stock disponible.

## Tests

Commande locale : `npm test`.

Le workflow GitHub Actions `.github/workflows/tests.yml` exécute la suite Node.js sur les push et pull requests visant `Local-dev`. Un commit ne doit être déclaré validé qu'après consultation du résultat effectif du workflow.

## Données, sécurité et limites

Le mode local historique repose sur le stockage du navigateur. Il ne constitue pas à lui seul un système GMP validé et ne fournit pas d'horodatage serveur, de piste d'audit inviolable, de synchronisation centralisée ou de conformité Part 11. Les services locaux de persistance et d'audit ne changent pas ces limites.

Les sauvegardes locales utilisent le mécanisme historique de révision et de contrôle de concurrence. La chaîne SHA-256 d'audit est un mécanisme de détection d'altération, pas une protection inviolable : un utilisateur pouvant modifier le stockage local peut aussi recalculer la chaîne.

Les pièces jointes Q-LOGBOOK sont stockées localement dans IndexedDB ; les anciennes pièces jointes data URL restent prises en charge pendant la transition. Aucune synchronisation multi-postes n'est active dans ce mode.

## Documentation de référence

- [État des modules](docs/modules/README.md)
- [Architecture globale](docs/architecture/qualexa-global-architecture.md)
- [Journal des changements](CHANGELOG.md)
- [Décisions techniques](DECISIONS.md)

Les fiches de modules précisent leur état réel, leurs dépendances et leurs limites. En cas de divergence, l'état du code et les tests exécutables priment sur une description cible ou historique ; la divergence doit ensuite être corrigée dans la documentation.