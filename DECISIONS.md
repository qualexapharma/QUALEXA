# Décisions techniques complémentaires

- D-01 : paramètres actifs de nettoyage centralisés dans `db.settings.company_structure["companyId::structure"]` ; `cleaning_validity_days` est conservé uniquement comme source de migration historique.
- D-02 : `cleaning_max_days = 0` désactive le critère temporel ; le critère de lots reste indépendant.
- D-03 : validité d’un nettoyage majeur attribuée après vérification AQ, mais son échéance est calculée à partir de la date/heure réelle de fin du nettoyage (jamais à partir de la date de déclaration, de début ou de vérification AQ). Si la date de fin est absente d’un enregistrement historique, elle n’est pas remplacée par la date de début/déclaration ; la date de début du suivi équipement reste le repli de compatibilité.
- D-04 : maintenance et hors service appliqués dès la signature de réalisation ; autres statuts déclarés appliqués après vérification AQ.
- D-05 : refus ou annulation restaure le statut précédent uniquement si le statut courant est encore celui imposé par l’opération.
- D-06 : expiration du nettoyage ne remplace jamais En maintenance, Hors service ou En attente de qualification.
- D-07 : le bandeau local rappelle que l’application n’est pas un système GMP validé.
- D-08 : la date de début du suivi nettoyage est conservée en ISO 8601 ; la valeur par défaut est l’instant de création, mais une date passée peut être saisie.
