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

## État de migration — branche Local-dev

La migration est **en cours et non déclarée finalisée**. L'application historique reste l'unique application opérationnelle et son point d'entrée reste index.html. Les fichiers historiques index.html, style.css et js/*.js sont conservés sans suppression ni débranchement.

Les modules ES déjà extraits couvrent notamment les formatters, références, persistance locale, habilitations, audit, politique de signature, politique de workflow, domaine équipement, archives et façade applicative E-Logbook. La façade applicative est testée indépendamment, mais elle n'est pas encore raccordée à l'interface historique. Les vues, formulaires, registres complémentaires, authentification et workflows complets doivent encore faire l'objet d'une migration avec parité fonctionnelle.

Le catalogue du portail décrit six solutions. E-Logbook reste servi par l'application historique ; DEVI, CAPA, RISKI, QA Academy et CLEAN ne sont pas encore des produits métier opérationnels. Leur présence dans le catalogue ne signifie pas que leurs fonctionnalités sont implémentées.

## Version applicative de référence

La version de référence demandée est **9.3**. Les changements métier de cette version incluent notamment la centralisation des paramètres de nettoyage par entreprise et structure, la gestion de validité après vérification AQ, les règles de statuts opérationnels, la date de début du suivi nettoyage, le blocage des opérations selon le statut équipement et la modification AQ contrôlée de la validité.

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