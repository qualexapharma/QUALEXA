# Plan de migration — QUALEXA E-Logbook

## 1. Règle de conservation

Aucun fichier historique de l'E-Logbook ne sera supprimé, renommé ou déplacé avant que son équivalent dans la nouvelle architecture ait été :
1. implémenté ;
2. relié à ses dépendances ;
3. vérifié par comparaison fonctionnelle ;
4. testé sur les parcours concernés ;
5. validé explicitement.

Les fichiers historiques à la racine et dans `js/` restent la référence fonctionnelle pendant toute la migration. La migration se fait par copie/extraction progressive, jamais par remplacement prématuré.

## 2. État de référence inspecté

Branche : `Local-dev`  
Version déclarée dans l'interface : `9.30`  
Fichiers d'entrée : `index.html`, `style.css`  
Scripts chargés actuellement, dans cet ordre :

1. `js/01-core.js`
2. `js/02-landing.js`
3. `js/03-supplementary-registers.js`
4. `js/04-app-dashboard-equipment.js`
5. `js/05-audit.js`
6. `js/06-operations-workflow.js`
7. `js/07-exports-settings.js`
8. `js/08-authentication.js`
9. `js/09-users-permissions.js`
10. `js/10-csv-import.js`

Ces fichiers sont toujours présents dans leur emplacement historique. Le dernier commit d'architecture n'a ajouté que des répertoires préparatoires et ce document ; il n'a pas supprimé ni modifié les fichiers historiques.

## 3. Cartographie initiale des responsabilités

| Source historique | Responsabilités identifiées | Destination cible principale |
|---|---|---|
| `index.html` | Structure des vues, portail, connexion, tableau de bord, formulaires et dialogues | `src/portal/` et `src/solutions/elogbook/pages/` ; découpage à effectuer par vue |
| `style.css` | Styles du portail, identité, navigation, composants et pages E-Logbook | `src/portal/` et `src/solutions/elogbook/styles/` ; séparation par périmètre |
| `js/01-core.js` | État local, initialisation DB, références, audit, navigation, vues, demandes de conseil | `src/core/` et `src/solutions/elogbook/services/` ; fichier transversal à décomposer en priorité |
| `js/02-landing.js` | Langue et préférences de la page d'accueil | `src/portal/` |
| `js/03-supplementary-registers.js` | Registres complémentaires, événements, signatures, détails et exports | `src/solutions/elogbook/modules/` |
| `js/04-app-dashboard-equipment.js` | Initialisation UI, tableau de bord, équipements, recherche et affichage des opérations | `src/solutions/elogbook/pages/` et `components/` |
| `js/05-audit.js` | Présentation et filtrage de l'audit trail | `src/core/audit-trail/` et interface E-Logbook |
| `js/06-operations-workflow.js` | Équipements, opérations, fin d'opération, signatures, annulation, vérification et détails | `src/solutions/elogbook/modules/` et `src/core/signatures/` |
| `js/07-exports-settings.js` | Archives, import/export, rapports et paramètres de nettoyage | `src/solutions/elogbook/services/`, `modules/` et `src/infrastructure/backup/` |
| `js/08-authentication.js` | Connexion et déconnexion locales | `src/core/authentication/` |
| `js/09-users-permissions.js` | Rôles, habilitations, utilisateurs, entreprises et structures | `src/core/users/`, `permissions/`, `companies/` et `structures/` |
| `js/10-csv-import.js` | Prévisualisation, validation et import CSV | `src/solutions/elogbook/services/` |

Cette cartographie est une première affectation par responsabilité. Les fonctions partagées et les dépendances croisées devront être vérifiées avant chaque extraction.

## 4. Ordre de migration contrôlé

### Phase 0 — Référence et inventaire
- Conserver la version 9.30 historique intacte.
- Recenser les fonctions, variables globales, événements DOM, clés localStorage et dépendances entre scripts.
- Définir les parcours de référence et les jeux de données de test.
- Documenter les écarts connus avant refactorisation.

### Phase 1 — Socle technique sans changement fonctionnel
- Définir le point d'entrée de la nouvelle application et les conventions de modules.
- Introduire les services partagés avec interfaces explicites.
- Préserver le stockage local actuel comme adaptateur temporaire.
- Éviter toute intégration Neon/Vercel à ce stade.

### Phase 2 — Extraction du Core
- Extraire progressivement identité locale, utilisateurs, habilitations, entreprises, structures, audit et signatures.
- Maintenir des adaptateurs de compatibilité tant que les modules métier historiques en dépendent.
- Comparer les résultats et les droits avec la version de référence.

### Phase 3 — Migration métier E-Logbook
- Portail et navigation.
- Tableau de bord et équipements.
- Registre principal et workflow de réalisation/vérification.
- Registres complémentaires.
- Audit trail et détails.
- Exports, archives, paramètres et import CSV.

Chaque sous-module est migré et vérifié séparément. Aucun basculement global n'est autorisé tant que tous les sous-modules requis ne sont pas acceptés.

### Phase 4 — Basculement contrôlé
- Faire pointer l'entrée applicative vers la nouvelle architecture uniquement après validation.
- Garder les sources historiques intactes pendant la période de comparaison et de stabilisation.
- Prévoir un retour arrière vers l'entrée historique.
- Toute suppression éventuelle des anciennes sources nécessitera une décision séparée après validation complète.

## 5. Critères minimaux d'équivalence

Pour chaque fonctionnalité migrée :
- mêmes données affichées et mêmes règles de calcul ;
- mêmes contrôles de saisie et messages de validation pertinents ;
- mêmes rôles, périmètres d'accès et restrictions ;
- mêmes transitions de workflow et séparation des tâches ;
- mêmes signatures et événements d'audit attendus ;
- mêmes imports/exports et traitement des erreurs ;
- absence de perte ou de modification involontaire des données locales ;
- tests positifs, négatifs et de non-régression documentés.

Une vérification de syntaxe seule ne vaut pas validation fonctionnelle. Les essais navigateur et les tests de parcours devront être réalisés et consignés.

## 6. Points de vigilance déjà identifiés à recontrôler

- Le stockage local et les contrôles exécutés côté navigateur ne constituent pas une architecture sécurisée ou une preuve de conformité GMP.
- Vérifier l'alignement entre les limites de nettoyage configurées par structure et les contrôles réellement appliqués lors de l'enregistrement d'une opération.
- Vérifier la séparation des tâches dans les workflows des registres complémentaires.
- Vérifier l'exhaustivité des entités incluses dans les fonctions d'export et de restauration d'archives.
- Vérifier la compatibilité structure/type d'opération lors de l'import CSV.
- Ne pas considérer les anciens comportements comme conformes par défaut : l'équivalence fonctionnelle et les écarts doivent être évalués explicitement.

## 7. Périmètre technique actuel

Développement sur `Local-dev` uniquement. Aucune modification de Neon, de Vercel ou de déploiement distant n'est incluse dans cette migration à ce stade.
