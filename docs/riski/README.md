# QUALEXA Q-RISKI — index des versions

Le module est autonome et limité aux analyses de risques. Les seules méthodes actuellement prises en charge sont l'AMDEC simple et l'AMDEC développée. Aucune intégration intermodule n'est incluse dans cette phase.

| Version | Lot | Contenu |
|---|---|---|
| 1.01 | Fondation | Structure du module, interface initiale et contrat de domaine |
| 1.02 | Dossiers | Création, recherche, numérotation, archivage et journal d'audit |
| 1.03 | AMDEC simple | Modes de défaillance, causes, effets, S/O/D et NPR |
| 1.04 | AMDEC développée | Justifications, actions, preuves et risque résiduel |
| 1.05 | Export PDF | Rapport imprimable avec registre, justifications et plan d'actions |
| 1.06 | Matrice | Cartographie Gravité × Occurrence et cotations résiduelles |
| 1.07 | Workflow | Soumission, revue, approbation, retour en correction et clôture |
| 1.08 | Pilotage | Indicateurs du portefeuille et filtres avancés |
| 1.09 | Critères NPR | Validation et classification selon les seuils de l'organisation |
| 1.10 | Réexamens | Calcul des échéances et états de réexamen périodique |
| 1.11 | Historique | Lecture sécurisée et paginée des événements d'audit par dossier |
| 1.12 | Traçabilité détaillée | Libellés métier et résumé des changements sur liste blanche de champs |
| 1.13 | Gouvernance | Indicateurs des réexamens et des actions de maîtrise |
| 1.14 | Liste de contrôle | Préparation structurée du réexamen par analyse, risque et action |
| 1.15 | Validation du réexamen | Contrôle de la conclusion, de la date et de la confirmation de chaque point requis |
| 1.16 | Suivi des actions | Priorisation des actions en retard, proches de l'échéance, sans date ou terminées |
| 1.17 | Réexamens persistants | Enregistrement transactionnel des dates, conclusions, confirmations et instantanés de contrôle |
| 1.18 | Historique des décisions | Consultation des réexamens par date, auteur et conclusion, avec audit trail |
| 1.19 | Rapport PDF enrichi | Ajout de l'historique des réexamens et du taux de confirmation au rapport |
| 1.20 | Planification | Enregistrement de l'intervalle et calcul de la prochaine échéance après réexamen |
| 1.21 | Gouvernance | Indicateurs du portefeuille : en retard, à échéance, planifiés et non planifiés |
| 1.22 | Export | Export CSV du portefeuille avec analyses, risques, actions et réexamens |

## Détails des versions 1.11 à 1.22

- **V1.11 — Historique :** route `GET /api/riski/analyses/:id/history`, limitée à l'entreprise de l'acteur CORE et paginée. Le panneau « Historique » est disponible depuis la fiche d'analyse.
- **V1.12 — Traçabilité :** les événements sont traduits en libellés lisibles. Les changements sont résumés à partir d'une liste blanche; les instantanés JSON bruts ne sont pas renvoyés au navigateur.
- **V1.13 — Gouvernance :** synthèse des réexamens en retard, du jour, planifiés, non planifiés et non applicables, ainsi que des actions ouvertes et inefficaces.
- **V1.14 — Liste de contrôle :** génération d'une liste de vérifications du périmètre, des références, des causes/effets, des cotations, des actions et, pour l'AMDEC développée, du risque résiduel. La liste est affichée dans la fiche d'analyse.
- **V1.15 — Validation :** contrôle métier des confirmations requises, de la conclusion et de la date du réexamen. Cette validation est disponible comme fonction métier, mais son enregistrement durable n'est pas activé.
- **V1.16 — Suivi des actions :** tableau de bord des actions avec état calculé par rapport à la date du jour et priorité des actions en retard. Le tableau présente les huit premières actions prioritaires du portefeuille chargé.
- **V1.17 — Réexamens persistants :** création de la table additive `qri_reviews` dans une migration séparée, endpoint de création et de lecture, contrôles serveur de conclusion/date/points obligatoires, stockage de l'instantané de la liste de contrôle et audit transactionnel.
- **V1.18 — Historique des décisions :** affichage de la date, du réviseur, de la conclusion et du nombre de points confirmés; les événements `REVIEW_RECORDED` rejoignent l'historique d'audit existant.
- **V1.19 — Rapport PDF enrichi :** le rapport charge les réexamens persistés et ajoute une section avec date, auteur, conclusion et points confirmés / total.

- **V1.20 — Planification :** chaque réexamen local validé enregistre un intervalle (1 à 3 650 jours) et calcule la prochaine échéance; l'intervalle et la date sont visibles dans l'historique du dossier.
- **V1.21 — Gouvernance :** les indicateurs du tableau de bord distinguent les dossiers en retard, à réexaminer aujourd'hui, planifiés, non planifiés et non applicables.
- **V1.22 — Export CSV :** téléchargement du portefeuille actuellement chargé avec les métadonnées des analyses, risques, cotations, actions et dernier réexamen. L'export reflète uniquement les données locales chargées.

## Limites fonctionnelles actuelles

Les réexamens V1.17 sont persistants après application de la migration `20261222_qriski_reviews_v117.sql`. Cette migration est uniquement versionnée dans GitHub et n'a pas été exécutée sur Neon. Jusqu'à son application contrôlée sur Local-dev, les routes de réexamen renverront une indisponibilité SQL; aucune donnée n'est enregistrée localement en remplacement.

Le raccordement complet du serveur API Q-RISKI au serveur Node authentifié reste requis pour un fonctionnement réel. La migration Neon est fournie mais non appliquée. Aucun déploiement Vercel n'est inclus dans ces versions.

## Choix d'interface des tableaux

- V1.05–V1.07 : tableaux HTML sémantiques, CSS responsive, en-têtes fixes et défilement horizontal.
- La matrice S × O est rendue en CSS Grid, adaptée à une visualisation 5 × 5.
- AG Grid Community reste une option envisagée pour une grille interactive avancée; son intégration dépend de la mise en place d'un bundler et d'une gestion de dépendances locales. Aucun chargement CDN n'est ajouté.

## Mise à jour — mode local de développement (22 décembre 2026)

Pendant la poursuite du développement, `src/solutions/riski/riski-api.js` délègue les opérations à `src/solutions/riski/riski-local-api.js`. Les dossiers et opérations pris en charge sont stockés dans le navigateur local. Ce mode évite les appels à une route API qui n'est pas encore montée dans le serveur authentifié.

Cette adaptation locale ne remplace pas le repository PostgreSQL comme solution multi-utilisateur : les données ne sont pas partagées entre navigateurs et ne sont pas une source centralisée. La migration V1.17 reste non appliquée. Neon et Vercel demeurent gelés. Pour le périmètre et les limites détaillés, consulter [docs/modules/riski.md](../modules/riski.md).
