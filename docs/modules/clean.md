# QUALEXA Q-CLEAN — état du module

## Mission cible
Gérer les activités de nettoyage et leur maîtrise : procédures, équipements/surfaces, paramètres, exécution, contrôles, écarts, revue et historique.

## État du dépôt
Une structure de module est présente (`calculations`, `components`, `data`, `modules`, `pages`, `services`, `styles`). Le runtime historique Q-LOGBOOK contient encore des règles et données liées au nettoyage, notamment les paramètres de validité. La migration fonctionnelle vers un module autonome n'est pas démontrée.

## Principes de migration
- Préserver les règles historiques et les données existantes.
- Documenter les formules, unités, paramètres, seuils et versions.
- Distinguer configuration, exécution, vérification et approbation.
- Tracer les changements de paramètres et les décisions.
- Ne pas recalculer rétroactivement les dossiers historiques sans règle approuvée.

## Limites
Ne pas confondre l'arborescence préparée avec un module opérationnel. Pas de persistance serveur dédiée, de workflow complet autonome ni de validation GMP revendiquée à ce stade.

## Priorités
Inventorier les fonctions historiques, établir les exigences et calculs, extraire les services avec tests de parité, développer les écrans locaux, puis préparer les intégrations CORE et serveur après autorisation.
