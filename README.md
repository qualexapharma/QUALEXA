# QUALEXA

## QUALEXA Q-ACADEMIE V1.8.0 — vingt-deux parcours professionnels

- Ajout de sept formations : GDP/distribution, maîtrise de la contamination, fabrication et contrôles en cours, fournisseurs et matières, microbiologie/asepsie, systèmes informatisés GxP, gestion des changements et performance qualité.
- Catalogue porté à quatorze parcours, avec cinq leçons, quatre questions d’évaluation, étude de cas et références pour chacun.
- Identité, rôles et habilitations toujours gérés par QUALEXA CORE. Contenus et progression restent en stockage local de développement.


## QUALEXA Q-ACADEMIE V1.5.0

- Affectation locale de parcours publiés à des identifiants de comptes déjà gérés par QUALEXA CORE.
- Vue apprenant filtrée sur les parcours affectés lorsqu'une affectation existe ; le catalogue reste accessible en l'absence d'affectation.
- Aucun compte autonome créé par Q-ACADEMIE. Les affectations et contenus restent locaux au navigateur en développement ; le raccordement à un service CORE côté serveur reste nécessaire pour un usage multi-utilisateur.


Plateforme modulaire de solutions dédiées à la qualité pharmaceutique.

## Solutions
- QUALEXA Q-LOGBOOK
- QUALEXA Q-DEVI
- QUALEXA CAPA
- QUALEXA Q-RISKI
- QUALEXA Q-ACADEMIE
- QUALEXA Q-CLEAN


## Positionnement produit — un écosystème d’applications indépendantes et interconnectées

**QUALEXA est un écosystème numérique dédié à l’industrie pharmaceutique : des applications spécialisées, indépendantes dans leur usage, mais conçues pour fonctionner ensemble.**

### Une liberté de composition pour chaque établissement

- **Application individuelle :** chaque solution peut être choisie et utilisée séparément, selon le besoin de l’établissement.
- **Combinaison de solutions :** deux ou plusieurs applications peuvent être associées pour couvrir un processus ou un domaine métier.
- **Écosystème complet :** les applications peuvent progressivement être réunies pour couvrir un périmètre plus large de l’entreprise pharmaceutique.

L’utilisation de plusieurs applications n’est donc pas une condition préalable à l’utilisation d’une solution QUALEXA. Le client choisit les applications dont il a besoin et peut enrichir son environnement au fil du temps.

### Deux grandes familles de solutions

- **QUALEXA eQMS :** applications spécialisées dans le management de la qualité, par exemple Q-LOGBOOK, Q-DEVI, Q-CAPA, Q-RISKI et Q-DOCS. Utilisées seules ou combinées, elles contribuent à couvrir les processus du système de management de la qualité.
- **QUALEXA PHARMA OPERATIONS :** applications destinées aux activités quotidiennes de l’entreprise pharmaceutique, notamment la production, le laboratoire, le nettoyage, la maintenance et la gestion des stocks.

QUALEXA CORE, QUALEXA AI et QUALEXA SPACE constituent des capacités transversales destinées à soutenir l’identité et les habilitations, les services partagés, l’intelligence et l’accès/pilotage de l’écosystème. QUALEXA ACADEMIE et QUALEXA NETWORK complètent cet environnement avec leurs domaines propres.

### Le principe d’interconnexion

Les applications conservent leur identité, leur interface et leur périmètre fonctionnel. Elles sont toutefois conçues pour partager, lorsque cela est pertinent et autorisé, les identités, les référentiels et les informations nécessaires à la continuité des processus.

**Exemple de continuité qualité :** une anomalie issue d’une opération suivie dans Q-LOGBOOK peut être reliée à une déviation dans Q-DEVI ; l’investigation peut conduire à une action dans Q-CAPA, à une évaluation dans Q-RISKI et, si nécessaire, à une mise à jour documentaire dans Q-DOCS ou à un besoin de formation dans Q-ACADEMIE.

Ces échanges doivent reposer sur des interfaces définies, des droits d’accès cohérents et une traçabilité adaptée. Ce scénario décrit le principe d’architecture cible ; il ne signifie pas que tous ces raccordements sont déjà implémentés ou validés.

### Doctrine directrice

1. Chaque application doit pouvoir apporter une valeur autonome.
2. Les applications doivent pouvoir être combinées sans duplication inutile des données.
3. Les échanges doivent être sécurisés, contrôlés et traçables.
4. L’ajout d’une application doit enrichir l’environnement existant sans créer une nouvelle île informatique.
5. Les fonctionnalités réellement disponibles, en développement ou planifiées doivent être distinguées clairement.

**Positionnement synthétique : QUALEXA — des solutions indépendantes, un écosystème unifié pour l’industrie pharmaceutique.**

## Architecture cible
- src/core/ : services transversaux, identité, habilitations, audit et signatures.
- src/portal/ : portail central, catalogue et navigation.
- src/solutions/ : domaines métier indépendants.
- src/integrations/ : contrats et échanges entre solutions.
- src/infrastructure/ : persistance, sauvegarde, synchronisation et journalisation.
- public/ : ressources et styles partagés.
- tests/ et docs/ : vérification, spécifications et validation.

## Portail QUALEXA — périmètre de la phase actuelle

La phase actuelle vise à livrer une plateforme QUALEXA avec un portail principal et un catalogue de six solutions indépendantes :

- **Q-Logbook** : solution disponible dans cette branche, ouverte depuis l'espace QUALEXA en réutilisant le runtime historique.
- **QUALEXA Q-ACADEMIE** : module pédagogique V1.2.0 disponible en développement local, spécialisé dans la formation en assurance qualité et management de la qualité. Il propose des parcours, des leçons, des quiz, un atelier pratique et un espace d'administration pédagogique local.
- **Q-DEVI, CAPA, Q-RISKI et Q-CLEAN** : autres solutions en évolution, selon leur état fonctionnel respectif.

Le parcours utilisateur est : page publique QUALEXA → authentification locale → espace central des solutions → ouverture d'Q-Logbook. Depuis Q-Logbook, le bouton « Espace QUALEXA » permet de revenir au portail sans fermer la session. L'écran de connexion permet également de revenir à la page publique.

L'architecture modulaire et les services extraits sont une base d'évolution, pas une obligation de réécrire intégralement Q-Logbook avant de livrer le portail. Les scripts historiques et les données locales restent préservés pendant cette phase.

## État technique — branche Local-dev

- Le point d'entrée index.html charge src/main.js.
- src/main.js initialise le catalogue de solutions et charge le runtime historique Q-Logbook comme adaptateur de compatibilité.
- Les six solutions sont déclarées dans src/portal/applications/solution-registry.js.
- L'authentification et les habilitations restent gérées localement par l'application ; aucun fournisseur externe d'identité n'est requis.
- L'accès à Q-ACADEMIE est attribué explicitement par l'administrateur via `qa-academy:access` dans les habilitations du compte.
- Q-ACADEMIE réutilise l'identité QUALEXA existante : aucun compte autonome n'est créé dans le module.
- En V1.0.0, le catalogue pédagogique, les contenus créés, la progression, les résultats de quiz et les réflexions de cas sont stockés localement dans le navigateur. Ils ne sont pas synchronisés entre postes et ne constituent pas un dossier de formation GMP validé.
- La persistance active reste locale au navigateur. La synchronisation centralisée multi-postes n'est pas activée.
- Les tests automatisés Node couvrent les services modulaires et plusieurs invariants du portail. Ils ne remplacent pas encore une recette navigateur complète, une revue de sécurité ni une validation GMP formelle.
- Aucun ancien script n'est supprimé dans cette phase.

Neon, Vercel et tout déploiement volontaire restent hors périmètre. Les éventuelles exécutions automatiques de workflows GitHub ne constituent pas une mise en production.

## Version applicative de référence

La version applicative de référence est désormais **QUALEXA 10.04** pour l’ensemble de l’écosystème et de ses solutions, y compris Q-Logbook. Les anciennes numérotations propres aux modules (notamment 9.x pour Q-Logbook) sont conservées uniquement dans l’historique du CHANGELOG ; elles ne constituent plus des versions applicatives actives. La version QUALEXA 10.04 doit être utilisée dans l’interface et dans les métadonnées des nouveaux exports. Les versions de schéma des archives et les versions internes des composants restent distinctes de la version applicative.

## Historique — Q-Logbook v9.36 : registres directs des réactifs et pièces de rechange

- Les registres de suivi des réactifs et des pièces de rechange acceptent directement les déclarations, sans création préalable d’un article.
- Chaque déclaration identifie la désignation, la référence / le lot et l’unité, puis renseigne le type de mouvement, la quantité et sa justification.
- Le stock est calculé par identité de produit/lot/unité et structure à partir des mouvements vérifiés AQ.
- Un article doit être créé avant toute déclaration. Son unité de gestion est reprise en lecture seule dans les mouvements.
- Le stock est calculé depuis le stock initial et les mouvements vérifiés AQ ; les brouillons et mouvements en attente ne sont pas comptabilisés.
- Les sorties sont contrôlées par rapport au stock disponible, y compris lors de la vérification AQ.
- L'accès au registre principal peut être activé ou désactivé indépendamment pour chaque structure de l'entreprise.

## Tests

Commande locale : npm test.

Le workflow GitHub Actions .github/workflows/tests.yml exécute la suite Node.js sur les push et pull requests visant Local-dev. Un commit ne doit être déclaré validé qu'après consultation du résultat effectif du workflow.

## Données, sécurité et limites

Le mode local historique repose sur le stockage du navigateur. Il ne constitue pas à lui seul un système GMP validé et ne fournit pas d'horodatage serveur, de piste d'audit inviolable, de synchronisation centralisée ou de conformité Part 11. Les services modulaires de persistance et d'audit sont des composants locaux et ne changent pas ces limites.

Les archives Q-Logbook historiques incluent les structures, registres supplémentaires, événements, paramètres et compteurs. L'import/export est réservé aux rôles habilités par l'application historique. Les comptes administrateurs globaux restent gérés localement ; les mots de passe en clair ne doivent pas être exportés.

Les sauvegardes locales utilisent le mécanisme historique de révision et de contrôle de concurrence. La chaîne SHA-256 d'audit est un mécanisme de détection d'altération, pas une protection inviolable : un utilisateur pouvant modifier le stockage local peut aussi recalculer la chaîne.

Les pièces jointes sont stockées localement dans IndexedDB ; les anciennes pièces jointes data URL restent prises en charge pendant la transition. Aucune synchronisation multi-postes n'est active.

## Périmètre technique

Le chantier reste limité au développement local sur Local-dev. Neon, Vercel, les services externes d'identité et tout déploiement restent hors périmètre.

### QUALEXA Q-ACADEMIE V1.4.0
- Sept parcours spécialisés d’Assurance Qualité pharmaceutique.
- Cinq leçons structurées et quatre questions d’évaluation par parcours.
- Objectifs, compétences visées, prérequis, cas pratiques et références externes.
- Migration locale non destructive du catalogue existant.
- Contenus et progression toujours locaux en développement ; pas de certification ni de validation GMP revendiquée.

## QUALEXA Q-ACADEMIE V1.4.0

- Seuil de réussite configurable par parcours (50 à 100 %, valeur par défaut 70 %).
- Résultats d'évaluation avec score, seuil, réussite/non-réussite et historique local.
- Synthèse apprenant des leçons terminées et des évaluations réussies.
- Ces indicateurs sont pédagogiques et locaux : ils ne constituent ni une certification ni un dossier de formation réglementaire.

## Documentation actualisée des modules — 22 décembre 2026

La documentation de référence par module est regroupée dans [docs/modules/README.md](docs/modules/README.md). Elle décrit séparément CORE, Q-LOGBOOK, Q-DEVI, Q-CAPA, Q-CLEAN, Q-RISKI, Q-ACADEMIE et Q-NETWORK, avec les limites réelles du code et les travaux restants.

**État de développement actuel :** la branche de travail est `Local-dev`. Le développement continue localement. Neon et Vercel restent gelés; aucune migration, modification de configuration ni déploiement ne doit être effectué pendant cette phase. Q-RISKI utilise actuellement son adaptateur local navigateur. Les autres modules conservent leurs modes et runtimes respectifs, décrits dans leurs fiches dédiées.

La présence d'un contrat, d'un écran ou d'un repository préparatoire ne signifie pas que le parcours est raccordé en environnement réel. Les statuts de chaque module doivent être lus dans sa fiche dédiée.
