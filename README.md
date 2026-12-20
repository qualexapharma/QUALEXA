# QUALEXA

Plateforme modulaire de solutions dédiées à la qualité pharmaceutique.

## Solutions
- QUALEXA E-LOGBOOK
- QUALEXA DEVI
- QUALEXA CAPA
- QUALEXA RISKI
- QUALEXA QA ACADEMY
- QUALEXA CLEAN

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

- **E-Logbook** : solution disponible dans cette branche, ouverte depuis l'espace QUALEXA en réutilisant le runtime historique.
- **DEVI, CAPA, RISKI, QA Academy et CLEAN** : solutions présentées dans le catalogue et dans l'espace connecté ; leurs pages décrivent le périmètre prévu et indiquent clairement qu'elles ne sont pas encore opérationnelles.

Le parcours utilisateur est : page publique QUALEXA → authentification locale → espace central des solutions → ouverture d'E-Logbook. Depuis E-Logbook, le bouton « Espace QUALEXA » permet de revenir au portail sans fermer la session. L'écran de connexion permet également de revenir à la page publique.

L'architecture modulaire et les services extraits sont une base d'évolution, pas une obligation de réécrire intégralement E-Logbook avant de livrer le portail. Les scripts historiques et les données locales restent préservés pendant cette phase.

## État technique — branche Local-dev

- Le point d'entrée index.html charge src/main.js.
- src/main.js initialise le catalogue de solutions et charge le runtime historique E-Logbook comme adaptateur de compatibilité.
- Les six solutions sont déclarées dans src/portal/applications/solution-registry.js.
- L'authentification et les habilitations restent gérées localement par l'application ; aucun fournisseur externe d'identité n'est requis.
- La persistance active reste locale au navigateur. La synchronisation centralisée multi-postes n'est pas activée.
- Les tests automatisés Node couvrent les services modulaires et plusieurs invariants du portail. Ils ne remplacent pas encore une recette navigateur complète, une revue de sécurité ni une validation GMP formelle.
- Aucun ancien script n'est supprimé dans cette phase.

Neon, Vercel et tout déploiement volontaire restent hors périmètre. Les éventuelles exécutions automatiques de workflows GitHub ne constituent pas une mise en production.

## Version applicative de référence

La version applicative actuelle est **9.39**. La numérotation évolue à chaque mise à jour : 9.3 (référence initiale), 9.31, 9.32, 9.33, 9.34, 9.35, 9.36, 9.37, etc. Chaque nouvelle livraison doit être inscrite en tête du CHANGELOG.md et affichée dans l’interface ainsi que dans les métadonnées des exports. Les changements métier de la version 9.3 incluent notamment la centralisation des paramètres de nettoyage par entreprise et structure, la gestion de validité après vérification AQ, les règles de statuts opérationnels, le démarrage du suivi de validité après nettoyage majeur vérifié AQ, le blocage des opérations selon le statut équipement et la modification AQ contrôlée de la validité.

## E-Logbook v9.36 — registres directs des réactifs et pièces de rechange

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

Les archives E-Logbook historiques incluent les structures, registres supplémentaires, événements, paramètres et compteurs. L'import/export est réservé aux rôles habilités par l'application historique. Les comptes administrateurs globaux restent gérés localement ; les mots de passe en clair ne doivent pas être exportés.

Les sauvegardes locales utilisent le mécanisme historique de révision et de contrôle de concurrence. La chaîne SHA-256 d'audit est un mécanisme de détection d'altération, pas une protection inviolable : un utilisateur pouvant modifier le stockage local peut aussi recalculer la chaîne.

Les pièces jointes sont stockées localement dans IndexedDB ; les anciennes pièces jointes data URL restent prises en charge pendant la transition. Aucune synchronisation multi-postes n'est active.

## Périmètre technique

Le chantier reste limité au développement local sur Local-dev. Neon, Vercel, les services externes d'identité et tout déploiement restent hors périmètre.