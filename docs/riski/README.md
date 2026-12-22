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
| 1.10 | Réexamens | Calcul des échéances et états de réexamen périodique |

## Choix d'interface des tableaux
- V1.05–V1.07 : tableaux HTML sémantiques, CSS responsive, en-têtes fixes et défilement horizontal.
- La matrice S × O est rendue en CSS Grid, adaptée à une visualisation 5 × 5.
- AG Grid Community reste le choix envisagé pour une grille de données interactive avancée (tri multi-colonnes, filtres, édition, virtualisation). Son intégration est conditionnée à la mise en place d'un bundler et d'une gestion de dépendances locales ; aucun chargement CDN n'est ajouté.

## État des environnements
Les migrations Q-RISKI sont conservées dans le dépôt. Elles ne doivent pas être exécutées sur Neon avant validation finale du développement. Aucun déploiement Vercel ne doit être lancé pendant cette phase.
