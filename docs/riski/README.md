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

## Détails des versions 1.11 à 1.16

- **V1.11 — Historique :** route `GET /api/riski/analyses/:id/history`, limitée à l'entreprise de l'acteur CORE et paginée. Le panneau « Historique » est disponible depuis la fiche d'analyse.
- **V1.12 — Traçabilité :** les événements sont traduits en libellés lisibles. Les changements sont résumés à partir d'une liste blanche; les instantanés JSON bruts ne sont pas renvoyés au navigateur.
- **V1.13 — Gouvernance :** synthèse des réexamens en retard, du jour, planifiés, non planifiés et non applicables, ainsi que des actions ouvertes et inefficaces.
- **V1.14 — Liste de contrôle :** génération d'une liste de vérifications du périmètre, des références, des causes/effets, des cotations, des actions et, pour l'AMDEC développée, du risque résiduel. La liste est affichée dans la fiche d'analyse.
- **V1.15 — Validation :** contrôle métier des confirmations requises, de la conclusion et de la date du réexamen. Cette validation est disponible comme fonction métier, mais son enregistrement durable n'est pas activé.
- **V1.16 — Suivi des actions :** tableau de bord des actions avec état calculé par rapport à la date du jour et priorité des actions en retard. Le tableau présente les huit premières actions prioritaires du portefeuille chargé.

## Limites fonctionnelles actuelles

Les fonctions V1.14 et V1.15 préparent le réexamen mais ne créent pas encore un dossier de réexamen persistant. Les dates, confirmations et conclusions ne sont donc pas enregistrées durablement. Le suivi V1.16 exploite les actions déjà renvoyées par le service.

Le raccordement complet du serveur API Q-RISKI au serveur Node authentifié reste requis pour un fonctionnement réel. Aucune migration Neon et aucun déploiement Vercel ne sont inclus dans ces versions.

## Choix d'interface des tableaux

- V1.05–V1.07 : tableaux HTML sémantiques, CSS responsive, en-têtes fixes et défilement horizontal.
- La matrice S × O est rendue en CSS Grid, adaptée à une visualisation 5 × 5.
- AG Grid Community reste une option envisagée pour une grille interactive avancée; son intégration dépend de la mise en place d'un bundler et d'une gestion de dépendances locales. Aucun chargement CDN n'est ajouté.
