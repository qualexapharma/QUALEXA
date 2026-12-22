# QUALEXA Q-CAPA — état du module

## Mission cible
Gérer les actions correctives et préventives depuis l'identification du problème jusqu'à la définition, l'approbation, l'exécution, la preuve, la vérification d'efficacité et la clôture.

## État du dépôt
L'arborescence du module est préparée (`components`, `data`, `modules`, `pages`, `services`, `styles`), mais ces répertoires ne contiennent pas encore un produit métier complet. Le module n'est pas à présenter comme opérationnel.

## Périmètre fonctionnel à développer
- Enregistrement et qualification de la source.
- Analyse de cause et justification du besoin d'action.
- Plan d'action avec responsable, échéance, priorité et livrables.
- Revue et approbation avec séparation des tâches.
- Suivi d'exécution, preuves et changements d'échéance justifiés.
- Vérification d'efficacité selon critères préétablis.
- Clôture, réouverture, historique et indicateurs.
- Contrôle des habilitations et audit.

## Dépendances et limites
CORE doit fournir identité et habilitations. Les liens futurs avec DEVI, RISKI et LOGBOOK doivent passer par des contrats versionnés; aucune intégration automatique n'est considérée active dans cette phase. Pas de persistance serveur ni de validation réglementaire revendiquée.

## Priorités
Établir le cahier des charges détaillé, les workflows et statuts, les règles de séparation des tâches, le modèle de données, les tests d'acceptation, puis construire le MVP local avant tout raccordement Neon/Vercel.
