# QUALEXA DEVI — Spécification fonctionnelle de référence

## Principes de conception
- Une déclaration unique, courte et accessible depuis un seul écran.
- Séparation entre événement observé, incident et déviation.
- Les événements déclarés comme incidents passent obligatoirement par une évaluation AQ.
- Si l'AQ requalifie un incident en déviation, le dossier source est conservé et une demande de complétion est transmise au déclarant.
- Le modèle entreprise / structure, les comptes, rôles, habilitations, signatures et audit doivent être réutilisés depuis QUALEXA CORE. DEVI ne crée pas de référentiel organisationnel autonome.
- Le workflow est standard, avec paramétrage contrôlé et versionné.
- Les données doivent être isolées par entreprise et structure autorisée.

## G × O × D
Une grille initiale est fournie. Elle est configurable ultérieurement par l'administrateur AQ. Les cotations, les seuils et les descriptions sont versionnés. Chaque déviation conserve la version utilisée lors de son évaluation. Une nouvelle version ne recalcule pas rétroactivement les anciens dossiers. La criticité mineure / majeure / critique découle du NPR et doit être validée par l'AQ.

Les seuils actuellement codés dans le prototype sont des valeurs de démonstration, pas des seuils réglementaires ni une décision AQ approuvée.

## Investigation
- Mineure : outil facultatif.
- Majeure : au moins un outil obligatoire.
- Critique : au moins un outil obligatoire ; un seul suffit.
- Outils RCA prévus : Ishikawa 5M/6M, 5 Why à profondeur libre, arbre des causes, QQOQCCP et chronologie.
- AMDEC est réservée à l'évaluation des risques et ne doit pas être présentée comme outil d'investigation des causes.

## Périmètre fonctionnel cible
Déclaration, qualification, évaluation d'impact, confinement, classification G×O×D, investigation, conclusion et causes, actions, vérification d'efficacité, approbations, audit trail, pièces justificatives, notifications, tendances, récidives, recherche de similarité, exports et intégrations CAPA / RISKI.

## État de la première tranche
Le prototype local comprend une première interface de navigation, déclaration d'événement, file d'incidents AQ, registre de déviations, calcul G×O×D, sélection de méthode d'investigation, actions simples et écran de paramétrage de grille. Les fonctions avancées et les intégrations CORE sont encore à développer et à valider. Les données sont actuellement isolées dans un stockage navigateur propre au prototype ; aucune conformité GMP ni validation réglementaire ne doit être revendiquée.


## Version 1.12 — Déclaration des événements (implémentation prototype)
- Formulaire de déclaration regroupé sur un seul écran : identification, source, catégorie, description, éléments concernés, pièces jointes et orientation initiale.
- Distinction entre date/heure d'observation et horodatage de saisie.
- Champs structurés pour produit, DCI, lots, équipement, lieu, opération, matière et référence documentaire.
- Validation des informations minimales : date valide et non future, entreprise, structure, description d'au moins 10 caractères et orientation valide.
- Sauvegarde locale du brouillon et restauration des champs sur le même navigateur.
- Affichage des métadonnées des fichiers sélectionnés. Le contenu binaire des fichiers n'est pas encore conservé.
- Soumission avec référence d'événement et aiguillage vers la file AQ des incidents ou vers un dossier de déviation.
- Les champs entreprise, structure et déclarant restent saisis localement dans ce prototype ; le raccordement à QUALEXA CORE n'est pas réalisé.
- La persistance demeure limitée au stockage local du navigateur. Aucun contrôle multi-utilisateur, signature électronique, audit trail réglementaire, synchronisation ou validation GxP n'est revendiqué.
