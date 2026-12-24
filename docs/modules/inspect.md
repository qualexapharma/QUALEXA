# QUALEXA Q-INSPECT

## Objectif
Un espace unique de création et de gestion des check-lists, de réalisation des audits et inspections, et de suivi des constats.

## Parcours disponibles dans le prototype
- Tableau de bord : compteurs des réalisations, modèles et constats ouverts.
- Check-lists : création de modèles STANDARD ou FREE, colonnes communes et chapitres.
- Nouvelle réalisation : audit ou inspection inopinée avec site, périmètre, date et responsable.
- Registre : recherche et consultation des réalisations.
- Suivi des écarts : constats, criticité, actions, responsables et échéances.

## Règles métier initiales
- Références séparées : AUD-AAAA-0001 et INS-AAAA-0001.
- Chaque réalisation conserve un instantané du modèle et de sa version.
- Les chapitres partagent la même structure de colonnes.
- Un constat peut être saisi au niveau d'un point de contrôle.
- Les niveaux de constat sont indicatifs et doivent être gouvernés par une procédure qualité approuvée.

## Limites actuelles
Le prototype utilise localStorage : les données restent dans le navigateur et ne sont ni centralisées, ni synchronisées, ni protégées comme des enregistrements GMP. Il ne doit pas être utilisé pour des dossiers qualité officiels. Avant tout usage GxP, prévoir persistance serveur, contrôle d'accès effectif, horodatage fiable, audit trail protégé, sauvegarde/restauration, signatures/approbations si requises, tests et validation informatique documentée.

Les modèles de check-lists métier détaillés seront ajoutés après réception et revue des documents sources de l'utilisateur. Aucun critère GMP spécifique n'est présenté comme approuvé à ce stade.
