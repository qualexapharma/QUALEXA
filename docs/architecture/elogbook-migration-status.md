# État de migration — QUALEXA vers l'architecture globale

Date de mise à jour : 20 décembre 2026  
Branche : Local-dev

## Décision de conservation

Les sources historiques index.html, style.css et les dix scripts js/*.js restent intactes et continuent de constituer l'application opérationnelle de référence. Aucun fichier historique n'est supprimé, déplacé ou débranché. Le point d'entrée historique reste actif : la bascule vers src/main.js n'est pas autorisée tant que la parité fonctionnelle, les tests navigateur et la validation ne sont pas démontrés.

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
