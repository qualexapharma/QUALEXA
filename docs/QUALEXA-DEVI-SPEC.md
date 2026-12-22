# QUALEXA Q-DEVI — Spécification fonctionnelle de référence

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


## Version 1.13 — Gestion des incidents et qualification AQ (prototype)
- La file des incidents présente la référence de l'incident, l'événement source, la description, le statut et les actions AQ disponibles.
- L'AQ peut demander des informations complémentaires au déclarant ; la demande et son horodatage sont conservés dans l'enregistrement local.
- L'AQ peut conclure à une non-déviation avec justification obligatoire. La clôture est proposée puis nécessite une approbation distincte et commentée.
- Si l'AQ conclut qu'un incident relève d'une déviation, un dossier de déviation est créé et lié à l'incident et à l'événement source. Les données disponibles sont préremplies.
- Le dossier est placé au statut « À compléter par le déclarant ». Une interface de complément permet de renseigner la description et les éléments concernés, puis de transmettre le complément à AQ.
- L'incident d'origine est conservé ; il n'est pas supprimé ni remplacé par la déviation.
- Après réception du complément, l'AQ peut confirmer la qualification de déviation, demander un autre complément ou conclure à une non-déviation.
- La confirmation AQ fait progresser le dossier existant ; elle ne crée pas une seconde déviation.
- Les décisions et soumissions ajoutent des entrées au journal local existant.

### Limites de l'implémentation 1.13
- Le routage vers le déclarant est simulé par un statut et un bouton de complément dans l'interface ; aucun système de notification ou d'identité/autorisation CORE n'est encore connecté.
- La séparation effective des rôles AQ, déclarant et approbateur n'est pas garantie par le prototype local.
- La persistance et le journal d'événements restent dans le stockage navigateur ; ils ne constituent pas un audit trail réglementaire.
- La clôture non-déviation possède une étape distincte d'approbation dans le prototype, mais la séparation des personnes et la signature électronique ne sont pas encore garanties.


## Version 1.14 — Structuration du dossier de déviation (socle métier)

- Introduction d'un modèle de dossier homogène, utilisé pour les déviations déclarées directement et celles issues d'une requalification AQ d'incident.
- Conservation de la référence et de l'identifiant de l'événement source, ainsi que des informations organisationnelles et opérationnelles disponibles.
- Initialisation de sections distinctes : qualification AQ, évaluation du risque, évaluation d'impact, confinement, investigation, causes, actions et approbations.
- Ajout d'une version de workflow portée par le dossier et d'un historique métier local des transitions.
- Ajout de règles de validation des informations minimales du dossier.
- La qualification AQ exige une décision, une justification et un évaluateur identifié.
- L'évaluation d'impact distingue explicitement « Impact identifié », « Aucun impact », « À déterminer » et « Non applicable ».
- Les mesures de confinement nécessitent une description, un responsable et une échéance ; leur création ne signifie pas qu'elles sont exécutées ou vérifiées.
- Les transitions de workflow sont séquentielles. La clôture finale ne peut pas être obtenue par une simple transition et reste soumise à une approbation distincte.
- Le modèle est isolé dans un module métier sans dépendance au navigateur pour faciliter les tests et une future intégration CORE.

### Limites de l'implémentation 1.14

- Les données restent enregistrées dans le stockage local du navigateur du prototype.
- Les identités d'acteurs passées au modèle sont des valeurs de prototype et ne constituent pas une authentification ni une habilitation CORE.
- Les sections d'impact et de confinement sont préparées dans le modèle métier ; leur interface complète et leurs circuits de vérification seront développés dans les tranches fonctionnelles suivantes.
- L'historique ajouté par ce module n'est pas un audit trail réglementaire inviolable.
- Le modèle n'est pas validé pour un usage GxP.


## Version 1.15 — Évaluation du risque G × O × D

- Vérification structurelle de la grille : cinq niveaux par dimension, valeurs uniques de 1 à 5, libellés renseignés et seuils NPR continus couvrant 1 à 125 sans chevauchement.
- Cotation séparée de la gravité (G), de l'occurrence (O) et de la détectabilité (D).
- Justification obligatoire pour chacune des trois cotations.
- Identification de l'évaluateur et horodatage de l'évaluation.
- Calcul du NPR par multiplication G × O × D et détermination de la classe selon les seuils de la grille utilisée.
- Conservation de la version et d'une copie complète de la grille dans chaque évaluation ; les changements ultérieurs de configuration ne modifient pas les dossiers antérieurs.
- Séparation entre l'enregistrement de l'évaluation et sa validation AQ. L'approbateur doit être identifié et fournir un commentaire.
- L'interface rappelle que D élevé correspond à une difficulté de détection plus importante.
- Les seuils fournis restent des valeurs de démonstration et doivent être définis, justifiés et approuvés par l'AQ avant tout usage opérationnel.

### Limites de l'implémentation 1.15

- L'identification de l'évaluateur et de l'approbateur est saisie dans l'interface prototype ; elle n'est pas encore vérifiée par QUALEXA CORE.
- La validation AQ locale ne constitue pas une signature électronique ni une approbation réglementaire.
- Les données et l'historique restent dans le stockage local du navigateur.
- Aucun seuil NPR ne doit être interprété comme une valeur réglementaire universelle.


## Version 1.16 — Évaluation d'impact

- Évaluation structurée et distincte par domaine : qualité du produit, lots, patient, procédé, équipement, validation du procédé, validation du nettoyage / contamination croisée, microbiologie, documentation / BPF, intégrité des données et exigences réglementaires.
- Chaque domaine doit recevoir une conclusion explicite : « Impact identifié », « Aucun impact », « À déterminer » ou « Non applicable ».
- « À déterminer » ne peut pas être assimilé à « Aucun impact ». Les statuts « Impact identifié », « À déterminer » et « Non applicable » exigent un commentaire ou une justification.
- L'évaluation conserve l'identité déclarée de l'évaluateur, l'horodatage, la conclusion générale et les commentaires par domaine.
- Les dispositions proposées pour les lots exigent une référence de lot et une justification. Les choix structurés couvrent quarantaine / blocage, contrôles complémentaires, libération après décision AQ autorisée, retraitement si autorisé, rejet et autre.
- L'enregistrement de l'évaluation est séparé de son approbation AQ. L'approbation exige un approbateur identifié et un commentaire ; elle n'est pas répétable.
- DEVI documente les décisions et leur justification mais ne libère, ne bloque ni ne rejette automatiquement un lot dans un système externe.

### Limites de l'implémentation 1.16

- Les dispositions de lots sont prises en charge par le modèle métier ; leur gestion détaillée et leur interface dédiée seront approfondies dans les versions suivantes.
- L'identité, les rôles et les signatures ne sont pas encore raccordés à QUALEXA CORE. L'approbation locale n'est pas une signature électronique réglementaire.
- Les données demeurent dans le stockage local du navigateur ; aucun usage GxP validé n'est revendiqué.


## Version 1.17 — Mesures de confinement

- Référentiel de types de confinement : quarantaine / identification, arrêt d'opération, blocage lot ou équipement, sécurisation, alerte des fonctions concernées, contrôle complémentaire, protection documentaire et autre.
- Chaque mesure possède une description, un responsable, une échéance, un auteur et un horodatage de création.
- Les états sont distincts : « À réaliser », « En cours », « Réalisée — vérification requise », « Vérifiée » et « Rejetée ».
- Le passage à « Réalisée — vérification requise » exige un compte rendu d'exécution ; les preuves peuvent être associées au modèle de données.
- La vérification est une étape séparée, avec vérificateur, décision « Efficace » ou « Inefficace », commentaire et horodatage. Une mesure inefficace est rejetée et reste visible dans l'historique.
- Les mesures vérifiées ou rejetées ne peuvent plus être modifiées par les fonctions ordinaires du prototype.
- Le journal métier conserve les événements de création, démarrage, réalisation et vérification.

### Limites de l'implémentation 1.17

- Les identités sont encore saisies / simulées dans le prototype et ne sont pas contrôlées par CORE ; les preuves sont des métadonnées métier et ne constituent pas encore un dépôt documentaire sécurisé.
- Les notifications, escalades, signatures électroniques, contrôles d'habilitation et audit trail réglementaire restent à développer.
- Aucun blocage réel d'un lot ou d'un équipement n'est transmis à un ERP / MES ; DEVI ne réalise aucune action opérationnelle externe automatiquement.


## Version 1.18 — Outils structurés d’investigation

- Espaces distincts par méthode, titre, problème, investigateur, statut et éléments collectés.
- Ishikawa 5M/6M avec branches catégorisées ; 5 Why à profondeur libre et arbre des causes avec liens parent-enfant.
- QQOQCCP classé par Qui, Quoi, Où, Quand, Comment, Combien et Pourquoi.
- Chronologie avec date/heure ; brainstorming et analyse documentaire pour la collecte structurée.
- Auteur et horodatage conservés pour chaque contribution ; conclusion obligatoire pour terminer l’analyse.
- AMDEC reste réservée à l’évaluation du risque et ne constitue pas une méthode RCA.

### Limites 1.18
- L’interface présente des cartes structurées et des branches liées ; l’édition graphique avancée, l’export PDF des diagrammes, les pièces jointes sécurisées et les signatures CORE restent à développer.
- Stockage local du navigateur ; prototype non validé GxP.


## Version 1.19 — Causes, preuves et conclusion RCA

- Types : cause racine, cause contributive, facteur aggravant ou cause non retenue.
- Statuts : potentielle, en cours d’investigation, confirmée ou rejetée. Une cause ne peut pas être créée directement comme confirmée.
- Chaque cause peut être reliée à plusieurs preuves ; chaque preuve conserve référence, description, source, auteur et horodatage.
- La confirmation exige au moins une preuve liée et une justification ; le rejet exige également une justification.
- Plusieurs causes racines et contributives peuvent être confirmées.
- La conclusion RCA conserve son auteur, sa date et les identifiants des causes confirmées qui la soutiennent.
- La conclusion est refusée sans cause confirmée ou si une cause confirmée ne possède pas de preuve et de justification.

### Limites 1.19
- Les preuves sont actuellement des métadonnées/références ; le dépôt binaire sécurisé, l’intégrité documentaire et la signature CORE restent à intégrer.
- Prototype local non validé GxP.


## Version 1.20 — Gestion des actions

- Cycle d'action structuré : type, description, responsable, échéance initiale et actuelle, priorité, statut, date de création et liens vers les causes.
- Relations plusieurs-à-plusieurs entre causes et actions ; les actions conservent une référence unique.
- La réalisation exige un compte rendu et conserve l'acteur et l'horodatage.
- La prolongation conserve la date initiale, la date demandée, le motif, le demandeur et la décision AQ ; seule une approbation modifie l'échéance active.
- L'annulation exige un motif ; la vérification ne peut pas être assimilée à la réalisation.
- Les statuts finaux sont protégés contre les modifications ordinaires.

### Limites 1.20
- Les rôles/identités restent locaux au prototype. L'intégration CORE, signatures, pièces justificatives sécurisées et interface complète de gestion des prolongations sont à réaliser. Non validé GxP.


## Version 1.21 — Vérification de l’efficacité

- Contrôle distinct de l'exécution, disponible uniquement après déclaration de réalisation de l'action.
- Conservation des critères d'efficacité, méthode, période d'observation, nombre d'opérations, résultats attendus/observés, responsable, auteur et horodatage.
- Méthodes : revue documentaire, observation terrain, contrôle/essai, analyse de tendance, audit ciblé ou autre méthode justifiée.
- Conclusion AQ séparée : efficace ou inefficace, avec justification et vérificateur obligatoires.
- Efficace : action vérifiée. Inefficace : action rejetée et suivi de réinvestigation/nouvelle action à traiter ; aucune clôture positive automatique.
- Une vérification conclue ne peut pas être conclue une seconde fois.

### Limites 1.21
- Le suivi de réinvestigation est enregistré mais sa création automatique reste à intégrer au workflow. Les signatures CORE et les contrôles d'accès ne sont pas encore intégrés. Prototype local non validé GxP.


## Version 1.22 — Workflow et approbations

- Transitions séquentielles : aucune étape ne peut être sautée et la clôture est exclue des transitions ordinaires.
- Toute transition fait l'objet d'une demande avec étape source/cible, demandeur, motif et horodatage.
- Approbation ou refus distinct, commenté et horodaté ; le demandeur ne peut pas approuver sa propre transition.
- Clôture finale distincte, réservée à l'étape « Approbation finale » et conditionnée au traitement des actions, confinements et approbations des évaluations de risque/impact lorsqu'elles existent.
- Les étapes standard sont protégées ; tout paramétrage futur doit être contrôlé et versionné.

### Limites 1.22
- Les habilitations réelles, délégations, signatures et notifications nécessitent QUALEXA CORE. Prototype local non validé GxP.


## Version 1.23 — Audit trail métier

- Entrées séquentielles avec type d'entité, identifiant, action, acteur, horodatage, justification, ancienne/nouvelle valeur et lien vers l'entrée précédente.
- Vérification de cohérence de la chaîne et détection des modifications accidentelles dans le prototype.
- Filtres par dossier, acteur, action et période.
- Les approbations, refus, transitions, changements de statut et événements documentaires doivent être journalisés.

### Limites 1.23
- Le hachage léger fourni est un contrôle de cohérence local, pas une protection cryptographique ni un audit trail inviolable. Le stockage navigateur reste modifiable. Horodatage de confiance, identité vérifiée, signature électronique, revue périodique et stockage protégé doivent être assurés par CORE / infrastructure validée.


## Version 1.24 — Gestion documentaire et archivage

- Registre de documents avec nom, référence, nom de fichier, type MIME, taille, déposant, date, classification, règle de conservation et lien métier.
- Liens possibles avec déviation, événement, investigation, cause, action, confinement ou évaluation.
- Gestion des révisions : une nouvelle version conserve l'ancienne et la marque « Remplacé » ; aucune version antérieure n'est supprimée.
- Statuts : brouillon, en vigueur, remplacé et archivé. Archivage et changements de statut exigent justification et acteur.
- Filtrage par lien métier et statut.

### Limites 1.24
- Le module enregistre les métadonnées uniquement. Le stockage binaire sécurisé, antivirus, empreinte cryptographique, contrôle d'accès, signature, conservation légale et archivage électronique pérenne restent à intégrer. Prototype non validé GxP.


## Version 1.25 — Tableau de bord et indicateurs
- Calcul centralisé des KPI : événements, incidents ouverts, déviations ouvertes, déviations critiques ouvertes, déviations clôturées, actions en retard et confinements en retard.
- Filtres de périmètre par entreprise, structure, département, produit, criticité, statut et période pour les déviations ; périmètre entreprise/structure/période pour les événements.
- Comptage des déviations par criticité, y compris les dossiers non évalués.
- Les calculs sont en lecture seule et ne modifient aucun dossier.
- Limite : les KPI incidents ne sont pas encore tous filtrés par le même périmètre que les déviations ; le tableau de bord reste un module métier non raccordé à CORE ni à une source de production validée.

## Version 1.26 — Tendances et similarités candidates
- Séries temporelles par mois, trimestre ou année, groupables par criticité, produit, département, équipement ou type.
- Recherche de dossiers potentiellement similaires par description et attributs partagés (produit, équipement, département, lots).
- Score de similarité indicatif et dimensions concordantes restitués pour revue humaine.
- Aucun rapprochement ne confirme automatiquement une récidive, une cause ou une déviation liée.
- Comparaison de tendances normalisées par volume de production à connecter ultérieurement à une source fiable ; aucun taux ne doit être calculé sans dénominateur documenté.
- Limite : les séries et scores sont des fonctions de calcul ; interface analytique, filtres complets et validation de la méthode de détection restent à réaliser.

## Version 1.27 — Configuration AQ versionnée
- Validation de la structure de la grille G×O×D : cinq niveaux par dimension, cotations uniques de 1 à 5, libellés requis et trois seuils continus couvrant NPR 1 à 125.
- Création d'une version brouillon avec identifiant de version, auteur, motif et instantané de configuration.
- Approbation séparée par une personne différente de l'auteur, avec commentaire et horodatage.
- Activation uniquement après approbation, avec conservation de la version précédente remplacée.
- Les dossiers existants conservent leur instantané de grille et ne sont pas recalculés automatiquement.
- Limite : ce module constitue le socle métier ; il n'est pas encore branché à l'écran de configuration existant ni à l'identité/habilitation CORE. Les seuils de démonstration restent non approuvés.

## Version 1.28 — Sécurité et matrice des habilitations
- Matrice de permissions par profils DEVI : déclarant, responsable, investigateur, responsable d'action, AQ opérationnel, AQ manager, AQ administrateur et administrateur QUALEXA.
- Contrôle de permission explicite pour chaque opération métier sensible.
- Vérification du périmètre entreprise et des structures autorisées avant accès à une ressource.
- Séparation des tâches pour les approbations : le demandeur ne peut pas approuver sa propre demande.
- Limite critique : cette matrice est une référence métier locale, non un mécanisme de sécurité effectif. Les rôles, sessions, contrôles serveur, isolation multi-tenant et signatures doivent être fournis par QUALEXA CORE avant tout usage réel.

## Version 1.29 — Contrats d'intégration avec l'écosystème QUALEXA

- Définition de cibles d'intégration contrôlées : CORE, Q-Logbook, CAPA, RISKI, CLEAN et QA Academy.
- Définition des types de données autorisés par cible et des directions entrant / sortant / bidirectionnel.
- Chaque contrat comporte une finalité, un responsable, un état, une trace de création et une approbation distincte.
- L'approbation autorise la conception détaillée, mais n'active aucune connexion.
- Liste de préparation technique : mapping, authentification, autorisation, gestion des erreurs, réconciliation, audit, validation et surveillance.
- Les intégrations restent des contrats documentés ; aucun échange externe réel n'est activé par cette version.

### Limites 1.29
- Les adaptateurs, API, files d'attente, mécanismes de reprise, chiffrement, supervision et tests de bout en bout restent à implémenter.
- Les autorisations et identités devront provenir de QUALEXA CORE.
- Aucun transfert vers CAPA, RISKI ou un autre module n'est considéré opérationnel à ce stade.

## Version 1.30 — Cadre d'assistance IA contrôlée

- Tâches autorisées : aide à la rédaction, contrôle de complétude, questions d'investigation, détection d'incohérences, suggestions de similarité, brouillons de rapports et synthèses de tendances.
- Toute suggestion conserve la tâche, le dossier concerné, le demandeur, le modèle utilisé, le résultat, les limites et l'horodatage.
- Revue humaine obligatoire avant toute réutilisation ; l'acceptation d'une suggestion ne l'insère pas automatiquement dans le dossier.
- Interdiction de déléguer à l'IA la criticité, la confirmation d'une cause racine, l'approbation, la signature, la clôture, la libération d'un lot ou une décision CAPA.
- Les suggestions doivent rester identifiables comme contenu généré et être vérifiées sur la base de preuves documentées.

### Limites 1.30
- Aucun fournisseur ou modèle IA n'est connecté dans le prototype.
- Confidentialité, minimisation des données, localisation, conservation, contrôle d'accès et évaluation des performances devront être définis avant tout usage.
- L'IA ne constitue ni une autorité AQ ni une preuve autonome.

## Version 1.31 — Préparation à la validation du système informatisé

- Création de cas de test reliés à une exigence, avec objectif, étapes, résultat attendu, criticité et responsable.
- Enregistrement distinct du résultat observé, de l'exécutant, de l'horodatage et des preuves.
- Un test réussi exige une preuve ; un test échoué doit être relié à une anomalie ou déviation.
- Revue indépendante documentée des résultats d'exécution.
- Synthèse des tests par statut, avec identification des tests non résolus.
- Le modèle de données prépare une matrice de traçabilité exigences → cas de test → résultats → preuves → anomalies.

### Limites 1.31
- Cette version fournit un socle de préparation et ne constitue pas une validation du système informatisé.
- Le plan de validation, l'analyse de risques GxP, les URS/FS/DS, les protocoles approuvés, les environnements maîtrisés, les preuves signées, les tests de sécurité, les tests de restauration et le rapport final restent à établir et approuver.
- Les tests automatisés du dépôt ne remplacent pas les tests de validation formels ni les preuves d'exécution contrôlées.

## Version 1.32 — Sauvegarde et continuité d'activité

- Définition d'un plan de continuité avec périmètre, propriétaire, RPO, RTO, fréquence, durée de conservation et emplacement de sauvegarde.
- Approbation distincte du propriétaire du plan.
- Enregistrement des exercices de restauration avec résultat, exécutant, RPO/RTO observés, preuve et commentaire.
- La préparation à la continuité n'est considérée satisfaisante qu'après approbation du plan et exercice de restauration réussi.
- Les exigences de sauvegarde, restauration, réplication, chiffrement, séparation des environnements, surveillance et conservation doivent être détaillées dans l'architecture cible.

### Limites 1.32
- Le module est un registre de planification et de preuves ; il n'exécute ni sauvegarde, ni restauration, ni réplication.
- Les RPO/RTO et la politique de rétention sont à définir par l'organisation et à approuver selon l'analyse de risques.
- Les sauvegardes devront être protégées, testées, surveillées et séparées des données de production.

## Version 1.33 — Formation et assistance utilisateurs

- Définition de formations initiales, périodiques, après changement et de remise à niveau.
- Chaque formation comporte objectif, rôle cible, responsable et échéance.
- Affectation nominative des participants et suivi de leur état.
- Enregistrement du résultat, de l'évaluateur, de la preuve et de l'horodatage ; un résultat « À renouveler » ne clôture pas la formation.
- Création de demandes d'assistance avec priorité et statut.
- Les données de formation sont destinées à être reliées à QA Academy et aux habilitations gérées par CORE.

### Limites 1.33
- L'affectation ou la réussite d'une formation dans ce prototype ne confère aucune habilitation applicative.
- Les notifications, évaluations de compétences, signatures, preuves documentaires sécurisées et intégrations QA Academy/CORE restent à réaliser.
- Les tickets ne sont pas encore reliés à un service de support externe.

## Version 1.34 — Stabilisation et revue de sortie

- Création d'une revue de stabilisation versionnée et attribuée à un responsable.
- Critères de sortie couvrant exigences, tests critiques, sécurité, migration, restauration, audit, formation, anomalies connues, documentation et approbation du propriétaire.
- Chaque critère exige un statut, une preuve et un commentaire.
- Décision finale distincte par un approbateur différent du responsable de revue.
- Le statut « Prêt pour étape de qualification » est refusé tant qu'un critère reste à évaluer ou non conforme.
- La décision de stabilisation ne vaut pas validation GxP ni autorisation de mise en production.

### Limites 1.34 et état global du programme
- Les modules 1.12 à 1.34 constituent des incréments de spécification et des socles de prototype ; leur présence dans le dépôt ne prouve pas leur intégration complète dans l'interface.
- Les intégrations CORE, sécurité serveur, signatures électroniques, stockage documentaire sécurisé, sauvegardes exécutées, notifications, synchronisation multi-postes et validation formelle restent des prérequis avant usage opérationnel GxP.
- La stabilisation doit être suivie d'une revue technique et fonctionnelle, d'une analyse de risques, d'une validation du système informatisé et d'une approbation organisationnelle formelle.

## Mise à jour — état de développement local au 22 décembre 2026

Le module Q-DEVI est structuré dans `src/solutions/devi/` autour de la déclaration d'événements, du dossier de déviation, de l'évaluation G×O×D et d'impact, du confinement, de l'investigation, des causes, des actions, de l'efficacité, des approbations, du tableau de bord et de l'historique.

Le runtime est un prototype local utilisant le stockage navigateur. Le contexte CORE et le contrôle d'accès du portail peuvent être utilisés côté client, mais ne constituent pas une autorisation serveur. Les notifications, signatures, persistance centralisée et intégrations intermodules ne sont pas considérées comme actives. Les seuils de criticité présents dans le prototype ne sont pas des seuils réglementaires approuvés.

Un diagnostic technique a été ajouté au message d'échec de chargement de Q-DEVI dans le portail afin de permettre d'identifier l'erreur exacte lors du prochain essai. La correction définitive du défaut de chargement reste conditionnée à l'observation de ce diagnostic et à un test navigateur.

La fiche d'état du module est disponible dans [docs/modules/devi.md](modules/devi.md).
