## Version 9.31

### Phase A — Nettoyage et statuts équipements
- A1 : paramètres de nettoyage centralisés par entreprise/structure et migration du champ historique.
- A2 : `cleaning_max_days = 0` désactive le critère jours ; le critère lots reste indépendant.
- A3 : calcul partagé de l’état de nettoyage pour le tableau de bord et les contrôles de saisie.
- A4 : validité de nettoyage calculée après vérification finale AQ.
- A5 : statuts maintenance/hors service appliqués à la signature de réalisation ; restauration conditionnelle après refus/annulation.
- A6 : bandeau permanent « Mode local – non conforme GMP » et documentation des limites.
- A7 : date de début du suivi nettoyage saisissable à la création/modification d’un équipement, avec valeur initiale proposée et audit via l’historique de l’équipement.
- A8 : statut maintenance/hors service appliqué immédiatement pour les déclarations AQ dont la réalisation est signée à la création.
- A9 : blocage explicite des opérations Pesée, Fabrication, Conditionnement, Utilisation équipement et Utilisation instrument CQ selon les statuts opérationnels.
- A10 : modification de validité AQ avec motif, confirmation mot de passe et plafond de la structure.
- A11 : restauration conditionnelle du statut équipement également lors d’une suppression logique.
- A12 : date de début du suivi nettoyage disponible dans le modèle et l’import CSV équipement.
- A13 : date de validité ajustée par AQ prise en compte dans le calcul d’état, sans dépasser le plafond de jours configuré.
- A14 : correction de validation du format de date dans la fonction de modification de validité.
