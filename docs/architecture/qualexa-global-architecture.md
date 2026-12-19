# Architecture globale QUALEXA

## 1. Vision
QUALEXA est une plateforme composée de six solutions métier indépendantes, au même niveau, accessibles à terme depuis un portail central. Le portail ne porte pas les règles métier.

## 2. Couches et responsabilités
- `core/` : identité interne, utilisateurs, habilitations, sociétés, structures, notifications, audit, signatures et composants communs.
- `portal/` : navigation, catalogue, paramètres transversaux et vues d'ensemble.
- `solutions/` : six domaines métier autonomes : E-Logbook, DEVI, CAPA, RISKI, QA Academy et CLEAN.
- `integrations/` : contrats versionnés, événements et adaptateurs de communication.
- `infrastructure/` : interfaces et adaptateurs de persistance, stockage, sauvegarde, journalisation et synchronisation.
- `public/` : images, icônes, logos et styles transversaux.
- `tests/` : tests unitaires, intégration et parcours métier.
- `docs/` : architecture, spécifications, validation et change control.

## 3. Identité et habilitations
Les comptes, mots de passe, signatures et habilitations restent gérés par le compte administrateur QUALEXA. Aucun fournisseur externe ne devient le gestionnaire obligatoire des identités. Les permissions sont évaluées par utilisateur, société, structure, solution et action. Une intégration SSO éventuelle ne pourra être qu'un mécanisme fédéré optionnel, sans transfert de l'autorité de gestion des comptes.

## 4. Isolation métier
Chaque solution possède ses propres modèles, services, composants, pages, styles et tests. Le Core fournit des capacités transversales mais ne contient pas les règles métier des solutions. Les dépendances entre solutions passent par les contrats de `integrations/`.

## 5. Architecture technique
Les solutions dépendent d'interfaces applicatives, jamais directement d'un fournisseur de base de données. Les adaptateurs locaux sont conservés pour le développement. La future persistance cloud doit permettre une base centralisée et la synchronisation multi-postes sans imposer son propre système d'identité.

## 6. Audit et signatures
Les événements métier doivent être traçables, horodatés et attribués. En mode local, le stockage navigateur ne garantit ni résistance à l'altération ni horodatage serveur fiable. Les signatures locales actuelles ne sont pas assimilables à une signature électronique réglementaire validée.

## 7. Stratégie de migration
L'ancienne application E-Logbook demeure intacte et utilisable comme référence. La nouvelle architecture est construite en parallèle. Aucun ancien fichier n'est supprimé, déplacé ou débranché avant migration, comparaison, tests de non-régression et validation explicite. Le basculement de l'entrée applicative est une étape distincte et réversible.

## 8. Périmètre exclu
Cette phase ne modifie ni Neon ni Vercel, ne configure aucun service cloud et ne déclenche aucun déploiement.
