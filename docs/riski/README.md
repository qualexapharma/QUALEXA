# QUALEXA Q-RISKI — index des versions

Le module est autonome et limité aux analyses de risques. Les méthodes prises en charge actuellement sont AMDEC simple et AMDEC développée.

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
| 1.10 | Réexamens | Calcul des échéances et états de réexamen périodique |\n| 1.11 | Historique | Lecture sécurisée et paginée des événements d’audit par dossier |\n| 1.12 | Traçabilité détaillée | Normalisation des événements et résumé des changements sur une liste blanche de champs |\n| 1.13 | Gouvernance | Indicateurs de réexamens en retard/à échéance, non planifiés et actions ouvertes/inefficaces |

## Choix d'interface des tableaux
- V1.05–V1.07 : tableaux HTML sémantiques, CSS responsive, en-têtes fixes et défilement horizontal.
- La matrice S × O est rendue en CSS Grid, adaptée à une visualisation 5 × 5.
- AG Grid Community reste le choix envisagé pour une grille de données interactive avancée (tri multi-colonnes, filtres, édition, virtualisation). Son intégration est conditionnée à la mise en place d'un bundler et d'une gestion de dépendances locales ; aucun chargement CDN n'est ajouté.

## État des environnements
Les migrations Q-RISKI sont conservées dans le dépôt. Elles ne doivent pas être exécutées sur Neon avant validation finale du développement. Aucun déploiement Vercel ne doit être lancé pendant cette phase.

## Détails des versions 1.11 à 1.13

- **V1.11 — Historique :** route de lecture `GET /api/riski/analyses/:id/history`, limitée à l'entreprise de l'acteur CORE. Pagination par identifiant d'audit, taille maximale de 100 événements. Le panneau « Historique » est disponible depuis la fiche d'analyse.
- **V1.12 — Traçabilité :** libellés métier des événements et résumé des changements calculé à partir d'une liste blanche de champs. Les instantanés JSON bruts ne sont pas renvoyés par l'API.
- **V1.13 — Gouvernance :** fonction de synthèse des réexamens échus, du jour, planifiés, non planifiés et non applicables, ainsi que des actions ouvertes et inefficaces. Elle exploite uniquement les champs déjà présents dans les données chargées.

Ces versions ajoutent les services et fonctions métier. L'affichage d'un panneau historique dans l'interface et la persistance des dates de réexamen restent à raccorder dans un lot ultérieur. Aucune migration Neon n'est incluse.
