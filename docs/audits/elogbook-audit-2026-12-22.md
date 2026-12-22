# Audit approfondi — QUALEXA Q-LOGBOOK / e-Logbook

- Date : 22 décembre 2026
- Branche examinée : `Local-dev`
- Commit de référence : `827b90c71e62456f394c4f9400d0f98cc4d311d1`
- Périmètre : runtime historique, services extraits, tests unitaires, configuration CI et documentation.
- Nature : audit statique du dépôt et lecture des résultats CI. Aucun déploiement, aucune modification Neon/Vercel, aucun test navigateur réel.

## 1. Conclusion exécutive

**Statut : NON FINALISÉ — corrections et recette requises avant toute qualification de mise en production.**

Le module dispose d'un socle fonctionnel conséquent et d'une suite de tests automatisés active. Cependant, le runtime historique reste le moteur effectif, les services extraits ne sont pas encore raccordés à tous les parcours, et l'application conserve un modèle local navigateur qui ne peut pas garantir à lui seul la sécurité, la disponibilité multi-postes ou l'inaltérabilité d'une piste d'audit réglementée.

Le dernier workflow GitHub Actions observé pour le commit de référence est terminé avec la conclusion **success**. Cela confirme le succès des contrôles automatisés configurés, pas la validation fonctionnelle complète du produit.

## 2. Constats classés par criticité

### Bloquant avant toute mise en production

1. **Identifiants administrateur de développement intégrés au code**
   - `js/01-core.js` contient un compte administrateur local initialisé avec un identifiant et un mot de passe fixes.
   - `DEV_MODE` est actuellement défini à `true`.
   - La zone de danger et les actions destructives doivent être neutralisées et contrôlées avant toute exposition de production.
   - Action : supprimer le secret statique du bundle, imposer un provisionnement contrôlé, désactiver le mode développement et tester les parcours d'administration.

2. **Authentification locale non adaptée à un environnement réglementé**
   - `src/core/authentication/local-authentication.js` compare le mot de passe fourni à la propriété `user.password`.
   - Le commentaire du service précise lui-même que la comparaison reste compatible avec le format historique et ne fournit pas un stockage sécurisé.
   - Le runtime historique contient également une branche de compatibilité avec comparaison en clair.
   - Action : concevoir une authentification serveur avec hachage robuste, gestion de session, révocation et contrôles côté serveur. Ne pas considérer le verrouillage local après échecs comme une protection serveur.

3. **Habilitations exécutées côté navigateur**
   - Les règles de rôles et de périmètre sont appliquées dans les scripts client.
   - Un contrôle d'interface n'est pas une frontière de sécurité : un utilisateur contrôlant son navigateur peut modifier l'état client.
   - Action : faire appliquer les autorisations sur le serveur pour toute lecture ou mutation sensible avant d'ouvrir un usage multi-utilisateur.

4. **Stockage local et audit trail**
   - Les données principales sont chargées depuis `localStorage`; les pièces jointes utilisent IndexedDB.
   - Le chaînage SHA-256 peut signaler certaines altérations, mais les données, le code et les empreintes restent sous le contrôle du navigateur.
   - Action : définir une persistance serveur, des droits d'écriture séparés, une conservation contrôlée, des sauvegardes et des vérifications d'intégrité indépendantes.

### Majeur — parité fonctionnelle et qualité des données

5. **Services E-Logbook extraits non raccordés de bout en bout**
   - Les services équipements, workflow, transitions, catalogue, archives et parsing CSV existent.
   - La documentation confirme que le runtime historique reste actif et que la parité exhaustive n'est pas démontrée.
   - Les dossiers UI/pages/modules/data restent essentiellement des emplacements réservés.
   - Action : établir une matrice de parité ancien/nouveau, raccorder domaine par domaine et conserver des tests de non-régression.

6. **Restauration d'archives : contrôle de bout en bout à compléter**
   - Le service normalise les archives historiques v3/v4, retire les mots de passe en clair et fusionne audit et compteurs.
   - Les tests couvrent les cas de compatibilité importants.
   - Il faut encore prouver dans le contrôleur réel : validation complète avant mutation, sauvegarde préalable, confirmation explicite, gestion des échecs de persistance et reprise après interruption.
   - Action : tests d'intégration sur le parcours réel d'import/restauration, sans écraser la base active pendant les tests.

7. **Workflow et signatures**
   - Des politiques pures vérifient la signature du déclarant, la vérification structure, la vérification AQ, les retours et l'annulation.
   - Les tests unitaires couvrent plusieurs cas de rôles et de séparation des tâches.
   - La signature actuellement visible dans le runtime ne doit pas être assimilée à une signature électronique réglementaire sans preuve d'identité, liaison durable à l'enregistrement, horodatage fiable et protection serveur.
   - Action : tester tous les chemins réels de workflow et documenter le sens exact de chaque signature.

8. **Périmètre des tests**
   - Les tests E-Logbook couvrent notamment archives, audit hash, état nettoyage, parsing CSV, façade applicative, équipements, catalogue, fin d'opération, transitions et politique de workflow.
   - La couverture reste principalement unitaire et ciblée sur des services extraits.
   - Aucun test navigateur/E2E n'a été démontré dans les fichiers et workflows examinés.
   - Action : ajouter des scénarios intégrés pour authentification, séparation entreprise/structure, CRUD, signatures, refus/correction, annulation, imports/exports, pièces jointes et restauration.

### Modéré — maintenance et cohérence

9. **Commentaires des fonctions**
   - Le contrôle `scripts/check-function-comments.mjs` cible uniquement `src/solutions/riski` et `src/server/riski`.
   - Il ne contrôle pas les fonctions de Q-LOGBOOK.
   - Action : étendre le contrôle à `src/solutions/elogbook`, aux services CORE utilisés et aux scripts historiques concernés, puis corriger les fonctions sans commentaire explicatif.

10. **Contrôles syntaxe et CI**
    - Le workflow `.github/workflows/tests.yml` exécute Node 22, le contrôle syntaxique JavaScript et `npm test`.
    - Le dernier workflow consulté pour le commit de référence est vert.
    - Action : conserver ces contrôles et ajouter les tests E2E, la couverture et des contrôles de sécurité sans exposer de secrets.

## 3. Couverture observée

| Domaine | État de l'examen | Évaluation |
|---|---|---|
| Authentification | Service local et runtime consultés | À sécuriser |
| Habilitations | Services et contrôles client partiellement consultés | Serveur manquant |
| Équipements | Domaine extrait et tests consultés | Couverture unitaire présente, parité à prouver |
| Nettoyage | Tests d'état consultés | Scénarios réels à compléter |
| Workflow | Politique et transitions consultées | Tests unitaires présents, E2E manquant |
| Audit | Snapshot et chaîne SHA-256 consultés | Non inviolable en stockage local |
| Archives | Service et tests consultés | Parcours réel de restauration à tester |
| CSV | Parsing et tests consultés | Import métier complet à vérifier |
| PDF/exports | Contrôleur historique consulté partiellement | Rendu et exhaustivité à vérifier |
| Interface | Sources consultées statiquement | Recette navigateur non effectuée |

## 4. Plan de finalisation obligatoire

### Étape 1 — Sécurisation du mode développement
- Retirer l'identifiant/mot de passe administrateur fixe du code distribué.
- Désactiver `DEV_MODE` hors environnement explicitement local.
- Vérifier les actions destructives et la restauration.
- Ajouter des tests qui empêchent le retour accidentel de ces paramètres.

### Étape 2 — Matrice de parité historique / services
- Établir les fonctions et règles métier du runtime historique.
- Associer chaque règle au service extrait correspondant.
- Documenter les écarts, cas non couverts et décisions de conservation.
- Ne basculer un domaine qu'après tests de parité.

### Étape 3 — Tests métier et E2E
- Authentification et verrouillage.
- Rôles, entreprise, structure et cloisonnement.
- Cycle complet d'une opération.
- Signatures distinctes et vérifications AQ.
- Refus, correction, annulation et historique.
- Nettoyage majeur/mineur et validité.
- Registres supplémentaires et mouvements.
- Export CSV/PDF/JSON, pièces jointes, import et restauration.

### Étape 4 — Architecture de persistance et d'audit
- Concevoir la persistance serveur et les autorisations serveur.
- Définir les garanties d'intégrité, sauvegarde et restauration.
- Maintenir l'environnement Neon gelé jusqu'à autorisation explicite.
- Ne pas prétendre à une conformité réglementaire sans validation et preuves documentées.

### Étape 5 — Recette et candidat final
- Contrôle syntaxique et tests automatisés.
- Tests navigateur desktop et mobile.
- Vérification des données historiques et des migrations.
- Rapport de recette avec résultats, anomalies restantes et approbation.
- Aucun déploiement sans autorisation explicite.

## 5. Règles de conduite pour la suite

- Travailler uniquement sur `Local-dev`.
- Ne pas modifier Neon ni Vercel.
- Ne pas déclencher de déploiement.
- Ne pas supprimer ni convertir des données historiques sans sauvegarde et test de restauration.
- Ajouter un commentaire français explicatif au-dessus de chaque fonction créée ou modifiée.
- Corriger une anomalie à la fois et exécuter les tests pertinents après chaque correction.
- Distinguer systématiquement tests unitaires réussis, tests navigateur réalisés et validation réglementaire.

## 6. Décision

Le socle Q-LOGBOOK mérite d'être conservé. La prochaine intervention doit commencer par **la sécurisation du mode développement et l'authentification**, puis par la matrice de parité du workflow et des habilitations. Les changements d'architecture serveur viendront après validation de ces étapes et selon les décisions du projet.

**Ce rapport est un audit statique initial, pas un certificat de conformité ni une recette finale.**
