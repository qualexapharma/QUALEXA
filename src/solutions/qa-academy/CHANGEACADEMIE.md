## V1.24.0 — navigation pédagogique et espace de lecture
- Déplacement des commandes « Précédente » et « Suivante » sous le dernier chapitre de la leçon, avec les repères de progression conservés au même endroit.
- Remplacement de la grande barre latérale verticale par une navigation horizontale en haut de l'espace ACADEMIE.
- Réduction de l'emprise de l'en-tête, maintien des rubriques et du retour aux solutions, avec adaptation tablette et mobile.
- Élargissement de la zone de lecture afin de mieux exploiter l'espace disponible.
- Aucun changement aux contenus, aux données de progression ou au modèle de stockage local.

## V1.23.1 — fiabilisation du lecteur et des échanges
- Suppression de la dépendance à `CSS.escape` pour retrouver le bouton d'échange d'une leçon ; la sélection compare directement les identifiants présents dans le DOM.
- Correction du test de version du module, qui attendait encore V1.20.0 alors que l'application était en V1.23.0.
- Aucun changement au modèle de stockage : les échanges restent locaux au navigateur en attendant les API CORE.

## V1.23.0 — confort de lecture
- Augmentation nette de la taille des textes des leçons, titres, contenus, quiz et ressources.
- Interlignage renforcé (jusqu'à 1.9 pour le corps des leçons), marges et espacements augmentés entre chapitres et leçons.
- Ajustements responsive pour conserver une lecture confortable sur mobile.

## V1.22.0 (espace d'échanges — prototype local)
- L'espace sous chaque leçon devient un espace d'échanges pédagogiques entre apprenants, et non un simple bloc de notes.
- Catégories de contribution : idée, question, expérience et ressource ; filtre par catégorie, réponses sous chaque contribution et signalement local.
- Préparation des liens de profil et du contact CORE (désactivés tant que les API CORE ne sont pas intégrées).
- Limite : stockage navigateur mono-utilisateur ; aucune visibilité inter-comptes, modération centralisée ou notification réelle avant intégration des services serveur CORE.

## V1.21.0 (prototype local)
- Ajout d'une icône de notes sous chaque leçon et d'une fenêtre flottante pour consulter, ajouter une note et répondre à une note existante.
- Préparation de l'évolution de contact apprenant-apprenant via QUALEXA CORE ; la messagerie CORE n'est pas encore intégrée.
- Limite explicite : les notes de cette version sont stockées localement dans le navigateur et ne sont pas partagées entre comptes ou appareils. Le partage réel nécessite un service serveur CORE avec contrôle d'accès.

## V1.20.0 (proposée)
- Parcours métiers : lecture formation par formation avec précédente / suivante.

## V1.19.0 (proposée)
- Lecteur de leçons pas à pas, avec pastilles de progression et navigation au clavier.

## V1.18.0 (proposée)
- Filtre des parcours par famille et recherche dans les formations.

## V1.17.0 (proposée)
- Sept parcours métiers ajoutés (13 au total), avec signalement des couvertures partielles.

## V1.16.0 (proposée)
- Six parcours métiers avec frise de progression ; les sujets sont désormais appelés « formations ».
- Correction : les boutons de navigation placés dans le contenu ne réagissaient pas.

## V1.15.0 (proposée)
- Suivi des compétences en cartes par parcours : progression, filtres, reste à faire et accès direct.

## V1.14.0 (proposée)
- Quiz des parcours présenté une question à la fois ; aucune tentative incomplète n'est enregistrée.

## V1.13.0 (proposée)
- Ishikawa interactif et sélection des hypothèses à vérifier (neuf étapes) ; défilement pendant le glisser-déposer.

## V1.12.0 (proposée)
- Glisser-déposer (souris et tactile) avec alternative clavier ; septième étape de classement des actions.

## V1.11.0 (proposée)
- Simulation : transitions, retour animé, barre de progression animée, écran de bilan avec étapes à retravailler ; réduction des mouvements respectée.

## V1.10.0 (proposée)
- Parcours 03 : simulation en six étapes, sélection multiple, remise en ordre, progression, score au premier essai, reprise locale et recommencement.

## V1.9.0 (proposée)
- Correction : leçons « undefined » des parcours 08 à 14, y compris dans les catalogues déjà enregistrés.
- Choix des quiz affichés dans un ordre aléatoire.
- Parcours 03 : explications du quiz et quatre exercices interactifs (décisions, calcul, réponse libre).

## V1.23.2 — correction du chargement ACADEMIE
- Correction d'une apostrophe non échappée dans le HTML de l'espace d'échanges pédagogiques, qui provoquait `SyntaxError: Unexpected identifier 'informations'` et bloquait l'import du module.
- Versionnement des imports ACADEMIE pour invalider les anciens fichiers en cache.
- Les messages d'avertissement restent affichés sans casser la chaîne HTML.
