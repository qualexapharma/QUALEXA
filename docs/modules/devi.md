# QUALEXA Q-DEVI — état du module

## Mission
Gérer le cycle de vie des événements qualité, incidents et déviations : déclaration, qualification AQ, évaluation des risques et impacts, confinement, investigation, causes, actions, efficacité, approbations et clôture.

## Fonctionnalités présentes dans le prototype local
- Déclaration d'événement et orientation initiale.
- Distinction entre événement, incident et déviation.
- File de qualification AQ, demande de complément et requalification en déviation avec conservation du dossier source.
- Dossier de déviation structuré.
- Évaluation G × O × D, grille configurable/versionnée dans le modèle métier.
- Évaluation d'impact et mesures de confinement.
- Outils d'investigation : Ishikawa, 5 Why, arbre des causes, QQOQCCP et chronologie.
- Gestion des causes, actions, vérification d'efficacité, approbations et historique.
- Tableau de bord et rapports imprimables.

## État d'exécution
Le module est accessible comme prototype local et conserve ses données dans le navigateur. Il réutilise le contexte CORE et contrôle d'accès du portail lorsqu'ils sont disponibles, mais cela ne remplace pas une autorisation serveur. Les notifications, signatures et échanges avec les autres modules ne sont pas encore des intégrations opérationnelles. Le chargement du module doit être validé après les derniers changements de navigation; en cas d'échec, le portail expose désormais le message technique.

## Règles métier
- Une déclaration d'événement reste distincte d'un incident et d'une déviation.
- Une requalification conserve l'événement et l'incident sources.
- Les seuils G × O × D codés dans le prototype ne sont pas des seuils réglementaires approuvés.
- L'AMDEC sert à l'évaluation des risques, pas à l'investigation des causes.
- Les approbations et la séparation des tâches nécessitent des contrôles serveur réels avant usage contrôlé.

## Limites et suite
Le stockage navigateur, les notifications simulées et l'audit local ne constituent pas un système multi-utilisateur validé. Priorités : corriger tout échec de chargement confirmé par diagnostic, compléter les tests, raccorder les services à CORE et à une persistance serveur après levée du gel, puis qualifier les intégrations CAPA/RISKI dans une phase ultérieure.
