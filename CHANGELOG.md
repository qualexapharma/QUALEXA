## QUALEXA Q-RISKI V1.20–V1.22 — planification, gouvernance et export local
- V1.20 : un réexamen complet exige un intervalle valide (1 à 3 650 jours), calcule et conserve la prochaine échéance.
- V1.21 : le tableau de bord distingue les réexamens en retard, dus aujourd'hui, planifiés, non planifiés et non applicables.
- V1.22 : export CSV du portefeuille local chargé, incluant les analyses, risques, cotations, actions et données du dernier réexamen.
- Correction de normalisation des champs des actions et risques issus des formulaires; les échéances et responsables sont désormais disponibles pour le suivi.
- Les scores résiduels sont conservés sous forme imbriquée et sous les champs plats attendus par l'interface; aucune diminution automatique du risque n'est appliquée.
- Ces fonctions restent limitées au stockage local du navigateur; aucune connexion Neon/Vercel ni partage multi-utilisateur n'est activé.

## QUALEXA CORE V2.4.1 — raccordement du client d'administration HTTP
- Le tableau de bord consomme désormais exclusivement les routes HTTP `/api/core/admin/*` ; aucun repository ni service PostgreSQL n'est exposé dans le navigateur.
- Ajout d'un client HTTP same-origin avec cookies de session, cache désactivé et transmission du jeton CSRF disponible.
- Les indicateurs sont chargés depuis les réponses API ; en cas d'API absente, la page reste en état indisponible sans données de substitution.

## QUALEXA CORE V2.4.0 — backend PostgreSQL d'administration
- Ajout du schéma PostgreSQL des organisations, structures, comptes centraux, rôles, accès modules, invitations et événements d'audit.
- Ajout du repository PostgreSQL transactionnel et des routes HTTP d'administration protégées par session CORE, rôle global_admin et validation CSRF.
- Les invitations sont déléguées à une outbox transactionnelle ; les comptes commencent en attente d'activation et aucun secret n'est exposé à l'interface.
- Protection des identités global_admin, audit append-only et refus de désactivation d'une structure encore utilisée.
- Correction de la validation d'e-mail et ajout de tests d'accès HTTP, CSRF et anti-usurpation d'identité.
- Migration non exécutée ; aucun pool PostgreSQL, fournisseur d'identité, dispatcher d'invitation ou montage HTTP n'est raccordé. Aucune activation en production n'est revendiquée.

## QUALEXA CORE V2.3.0 — tableau de bord de l'administrateur global
- Remplacement de l'écran d'administration exposé depuis Q-Logbook par un espace CORE dédié : vue générale, comptes, organisations, structures, rôles/habilitations et audit.
- Interface responsive et navigation par sections ; le tableau de bord est réservé au rôle `global_admin` présent dans le contexte CORE.
- Ajout d'un pont de contexte explicitement limité au runtime local de développement ; il ne constitue pas une authentification serveur ni une preuve d'autorisation.
- Sans repository serveur d'administration, les données restent indisponibles et les actions de création/modification sont désactivées. Aucun stockage local n'est utilisé comme source de vérité CORE.
- Le service métier V1.0.0 et ses validations restent le contrat de raccordement du futur repository persistant.

## QUALEXA CORE — Administration centrale V1.0.0
- Ajout du service métier central pour la gestion des comptes, organisations, structures, rôles, habilitations de modules et consultation de l'audit.
- Seul le rôle CORE `global_admin` peut appeler les opérations d'administration ; l'identité de l'acteur est dérivée du contexte CORE.
- Validation stricte des rôles et modules autorisés, pagination bornée, justification obligatoire des changements de statut et protection contre l'auto-désactivation.
- Création des comptes sans mot de passe en clair : l'infrastructure devra fournir un parcours sécurisé d'invitation/activation.
- Ajout de tests unitaires couvrant les refus d'accès, les entrées invalides et les règles de gouvernance.
- Contrat documenté ; aucun repository serveur d'administration n'est encore raccordé. Le tableau historique reste local au runtime de développement et n'est pas la source de vérité CORE.

## QUALEXA CORE V2.2.0 — espace personnel central
- Ajout d'un accès « Mon compte » depuis le hub QUALEXA et l'espace Q-Logbook.
- Fenêtre centrale de personnalisation des coordonnées et préférences autorisées ; identité, organisations, statut, rôles et habilitations restent administrés par l'administrateur global.
- Le formulaire utilise exclusivement les services CORE ; sans repository serveur authentifié, les champs restent désactivés et aucun stockage local de substitution n'est effectué.
- Chargement et mise à jour du profil et de l'avatar via les services CORE lorsqu'ils sont raccordés.

## QUALEXA CORE V2.1.0 — compte attribué et espace personnel
- Seul l'administrateur global crée, attribue, active, suspend et désactive les comptes ; aucune inscription autonome depuis le portail ou les modules.
- Définition d'un espace central « Mon compte » permettant la personnalisation d'une liste blanche d'informations personnelles.
- Identité officielle, e-mail de connexion, statut, organisations, rôles et habilitations restent administrés par CORE.
- Le service de profil accepte téléphone, LinkedIn, titre professionnel, biographie, visibilité, langue et fuseau horaire ; nom et prénom ne sont pas modifiables par cette API.
- Contrat métier/documentaire uniquement : le service reste inactif tant que l'infrastructure serveur authentifiée et le repository CORE ne sont pas raccordés.

## QUALEXA Q-NETWORK V2.7.0 — séparation du compte central et des modules
- Retrait de « Mon profil » et « Messagerie » de la navigation et des écrans Q-NETWORK : ces fonctions relèvent exclusivement de QUALEXA CORE.
- Q-NETWORK ne constitue pas un compte : les personnes référencées dans ses annuaires et activités sont des fiches métier, sans création d'identité ni attribution automatique d'accès.
- L'identité, les coordonnées personnelles, l'avatar, les notifications, la messagerie, les rôles et les habilitations restent sous l'autorité unique de CORE.
- Les données professionnelles propres à Q-NETWORK restent rattachées à l'identifiant CORE et contrôlées selon les habilitations.

## QUALEXA CORE — Profils & messagerie V1.4.1
- Gestion des erreurs de session et de corps JSON malformé dans le handler HTTP ; refus explicite des destinataires non disponibles.

## QUALEXA CORE — Profils & messagerie V1.4.0
- Ajout d'un handler HTTP indépendant du framework pour les routes profils, avatars, messagerie et notifications.
- Vérification de session CORE sur chaque requête, contrôle CSRF sur les écritures, réponses sans cache et erreurs serveur non divulguées.
- Routes non montées automatiquement : l'application serveur doit fournir la session, le vérificateur CSRF et le repository validé.

## QUALEXA CORE — Profils & messagerie V1.3.1
- Correction de la clé composite des profils pour les comptes sans entreprise active.
- L'avatar met à jour un profil existant au lieu de créer un profil incomplet.

## QUALEXA CORE — Profils & messagerie V1.3.0\n- Ajout d'un repository PostgreSQL serveur injectable : profils, boîtes de réception/envoi, lecture des messages et intégration transactionnelle au service central de notifications.\n- Ajout du schéma SQL versionné pour les profils et messages privés, sans créer de comptes ou d'organisations parallèles.\n- Tests du contrôle d'identité serveur, du cloisonnement destinataire et du rollback transactionnel.\n- Adaptateur non activé : nécessite une session CORE serveur, un résolveur utilisateur, un writer de notifications et un stockage privé d'avatars.\n\n## QUALEXA CORE — Profils & messagerie V1.1.0
- Transmission systématique du contexte organisationnel CORE à l'adaptateur repository pour permettre les contrôles d'isolation multi-entreprise côté serveur.
- Documentation du contrat repository, des règles de confidentialité et des critères de sécurité avant activation.

## QUALEXA CORE — Profils & messagerie V1.0.0
- Ajout d'une couche métier CORE commune pour les profils, avatars, messagerie privée et notifications.
- Identité expéditeur/propriétaire toujours dérivée du contexte CORE ; champs de profil en liste blanche.
- Validation des coordonnées, liens LinkedIn, formats et tailles d'avatars, contenu et pagination.
- Contrat repository sans stockage navigateur ; envoi du message et création de notification à réaliser atomiquement par l'adaptateur serveur.
- Sécurité serveur, contrôle d'accès, stockage privé des avatars et persistance restent obligatoires avant activation réelle.

## QUALEXA PORTAIL V1.48.0 — accès direct et grille modernisée
- Accès direct à QUALEXA Q-ACADEMIE et QUALEXA Q-NETWORK depuis leurs cartes dans la grille de l'espace connecté, avec contrôle d'habilitation CORE conservé.
- Libellés des actions harmonisés : « Accéder à… » pour les modules ouvrables.
- Grille responsive modernisée : cartes hiérarchisées, repères visuels, statuts, survols sobres et adaptation mobile.
- Les modules en préparation restent clairement distingués et ne deviennent pas artificiellement accessibles.

## QUALEXA Q-NETWORK V2.5.0 — profil professionnel CORE

- Ajout de l’écran « Mon profil professionnel » en lecture seule, alimenté par l’identité et l’organisation active fournies par CORE.
- Affichage des informations principales : compte, fonction, rôles, organisation, secteur, pays et site web lorsqu’ils sont disponibles.
- Aucune modification locale du compte : les mises à jour d’identité et d’organisation restent du ressort du service central autorisé.
- Nettoyage des références de formation dans les espaces d’opportunités et la recherche Q-NETWORK ; le catalogue de formation relève de QUALEXA Q-ACADEMIE.

## QUALEXA Q-NETWORK V2.4.4 — nettoyage de navigation et cohérence fonctionnelle

- Retrait définitif des écrans, routes et services front-end de demandes de devis et de consultations d’experts, conformément au périmètre de navigation retenu.
- Retrait de l’entrée de formation de Q-NETWORK : les formations relèvent de QUALEXA Q-ACADEMIE.
- Conservation des annuaires entreprises, experts, fournisseurs et laboratoires, des missions et du recrutement.
- Version affichée et test de version harmonisés sur Q-NETWORK 2.4.4. Les fonctions dépendant d’API persistantes restent indisponibles tant que les services métier autorisés ne sont pas raccordés.

## QUALEXA Q-ACADEMIE V1.8.0 — formation interactive en validation du nettoyage

- Ajout du parcours 22 « Validation du nettoyage — parcours opérationnel interactif ».
- 8 leçons structurées, 8 questions d'évaluation avec correction, 5 travaux pratiques dans une étude de cas fil rouge.
- Contenus : stratégie fondée sur le risque, HBEL/PDE, choix du worst-case, justification des limites, swab/rinçage, récupération, méthodes analytiques, exécution des runs, gestion des écarts et surveillance continue.
- Références officielles : EMA, PIC/S PI 006-4, FDA, Health Canada, EudraLex et OMS.
- Les réponses aux ateliers sont sauvegardées localement par apprenant et par formation. Les évaluations restent formatives et ne constituent pas une qualification professionnelle ou une validation réglementaire.
- Catalogue porté à 22 parcours, 113 leçons et 92 questions.

## QUALEXA Q-ACADEMIE V1.7.0 — parcours spécialisés et pédagogie interactive

- Ajout de sept parcours spécialisés (15 à 21) : gestion des risques ICH Q9(R1), qualification des équipements/utilités, validation du nettoyage, audits internes, réclamations et rappels, revue qualité produit et gestion des fournisseurs.
- Catalogue porté à 21 parcours, 105 leçons et 84 questions d'évaluation.
- Études de cas rendues interactives : réponses structurées par tâche, sauvegarde locale par apprenant et parcours, affichage volontaire des repères de correction.
- Références des nouveaux parcours limitées à des organismes officiels (ICH, OMS, Commission européenne, FDA et PIC/S).
- La pédagogie s'inspire de formats publics de formation professionnelle (positionnement, séquences, cas pratiques et évaluation), sans reprendre les contenus propriétaires de CEFIRA.
- Les réponses aux cas et la progression restent locales au navigateur en développement ; aucune certification ni validation réglementaire n'est délivrée.

## QUALEXA Q-ACADEMIE V1.6.0 — ajout de sept formations professionnelles

- Ajout du parcours 08 : Bonnes pratiques de distribution et GDP.
- Ajout du parcours 09 : Maîtrise de la contamination et environnements propres.
- Ajout du parcours 10 : Fabrication pharmaceutique et contrôles en cours de procédé.
- Ajout du parcours 11 : Gestion des fournisseurs, matières premières et articles de conditionnement.
- Ajout du parcours 12 : Microbiologie pharmaceutique et maîtrise des procédés aseptiques.
- Ajout du parcours 13 : Systèmes informatisés, validation et gouvernance des données.
- Ajout du parcours 14 : Gestion des changements, maîtrise des écarts et amélioration de la performance.
- Chaque parcours comporte cinq leçons, quatre questions d’évaluation, une étude de cas, des objectifs, des compétences visées et des références externes.
- Migration non destructive : les sept nouveaux parcours sont ajoutés sans écraser les contenus personnalisés ou les parcours déjà enregistrés.
- Les comptes et habilitations restent gérés par QUALEXA CORE ; le stockage local de développement n’est pas centralisé ni GMP-validé.

## QUALEXA Q-ACADEMIE V1.5.0 — affectations pédagogiques et espace apprenant

- Ajout de l'affectation d'un parcours publié à un identifiant de compte existant, fourni par QUALEXA CORE.
- Ajout de la liste des affectations dans l'administration pédagogique.
- Filtrage de l'offre apprenant sur ses parcours affectés lorsqu'au moins une affectation existe ; le catalogue reste visible lorsqu'aucune affectation n'est enregistrée.
- Contrôle des identifiants et refus d'affecter un parcours en brouillon.
- Aucun compte n'est créé, modifié ou désactivé par Q-ACADEMIE ; l'identité et les habilitations restent dans CORE.
- Affectations locales au navigateur en développement uniquement ; pas de synchronisation multi-postes ni de contrôle serveur. Une intégration de production doit passer par un service CORE autorisé.

## QUALEXA Q-ACADEMIE V1.4.0 — sept parcours complets d’Assurance Qualité

- Ajout de sept parcours structurés : fondamentaux AQ/BPF, documentation et intégrité des données, déviations/OOS/OOT/CAPA, management des risques ICH Q9(R1), qualification/validation, contrôle qualité analytique, audits/inspections et amélioration continue.
- Chaque parcours comprend cinq leçons, objectifs et compétences visées, prérequis, étude de cas professionnelle, quiz de quatre questions et références externes.
- Ajout de l’affichage des compétences, prérequis, cas pratiques corrigés et références dans l’espace d’apprentissage.
- Ajout du suivi des compétences : statut à démarrer, en cours ou acquise après achèvement des leçons et réussite de l’évaluation finale.
- Renommage du quiz de parcours en évaluation finale.
- Migration non destructive du catalogue local : les sept parcours sont ajoutés sans écraser les parcours personnalisés ou les contenus existants.
- Version visible et cache-busting alignés sur V1.4.0.
- Les comptes et habilitations restent gérés par QUALEXA CORE. Les contenus et progressions restent en stockage local de développement ; aucune synchronisation multi-utilisateur, certification ni validation GMP n’est revendiquée.

## QUALEXA Q-ACADEMIE V1.3.0 — évaluations et suivi des acquis

- Seuil de réussite configurable par parcours (50–100 %, défaut 70 %).
- Résultats calculés avec score, pourcentage, seuil et statut de réussite.
- Validation stricte des réponses soumises.
- Synthèse apprenant des leçons terminées et des évaluations réussies.
- Indicateurs pédagogiques locaux uniquement : aucune certification ni validation GMP revendiquée.

## QUALEXA Q-ACADEMIE V1.2.0 — structuration des contenus pédagogiques

- Ajout de la structuration des leçons par chapitre et sous-chapitre.
- Ajout du référencement de ressources externes de type PDF, vidéo ou lien HTTPS.
- Affichage des chapitres et des ressources dans l'espace d'apprentissage.
- Validation des liens de ressources : URL HTTPS et intitulé obligatoires.
- Les fichiers ne sont pas téléversés : les ressources sont référencées par lien externe uniquement.
- Conservation des comptes et habilitations dans QUALEXA CORE.
- Persistance locale au navigateur en développement ; aucune synchronisation centralisée ou validation GMP revendiquée.

## QUALEXA Q-ACADEMIE V1.1.0 — évolution pédagogique et identité de marque

- Correction du nom public du module : QUALEXA Q-ACADEMIE dans le portail, le catalogue, l'interface et les messages.
- Version du module portée à V1.1.0.
- Ajout de l'édition des questions de quiz depuis l'administration pédagogique.
- Ajout du cycle de vie des parcours : brouillon et publié.
- La publication est refusée tant que le parcours ne contient pas au moins une leçon et une question d'évaluation.
- Maintien de l'identité et des habilitations QUALEXA CORE ; aucun compte indépendant n'est créé.
- Persistance toujours locale au navigateur en développement : pas de synchronisation centralisée ni de validation GMP revendiquée.

## QUALEXA Q-Académie V1.0.0 — socle pédagogique spécialisé

- Activation de QUALEXA Q-Académie dans le portail avec chargement à la demande et affichage de la version du module.
- Ajout de parcours de démarrage en système qualité pharmaceutique, déviations/CAPA, gestion des risques et audit qualité.
- Ajout de l'espace d'apprentissage, des leçons, du suivi de progression par utilisateur et des quiz de consolidation.
- Ajout d'un atelier pratique d'investigation d'une déviation avec sauvegarde locale de la réflexion de l'apprenant.
- Ajout d'une administration pédagogique permettant de créer des parcours et d'ajouter des leçons.
- Ajout de l'habilitation `qa-academy:access` dans l'administration locale des comptes ; les comptes et les rôles restent gérés par QUALEXA, sans compte autonome dans le module.
- Les données pédagogiques et la progression sont locales au navigateur en développement. Aucune synchronisation multi-postes, correction par formateur, certification ni validation GMP n'est revendiquée.

## Version QUALEXA 10.01 — version applicative unifiée

- Adoption de QUALEXA 10.01 comme identifiant unique de version pour l’ensemble de l’écosystème et de ses solutions, y compris Q-Logbook.
- Les anciennes versions Q-Logbook 9.x restent dans le changelog comme historique des évolutions ; elles ne sont plus affichées comme versions applicatives courantes.
- Alignement de l’interface, du tableau de bord et des métadonnées des nouvelles archives sur QUALEXA 10.01.
- Les numéros de schéma d’archive et les versions internes des composants restent inchangés : ils identifient des formats ou composants techniques, pas la version globale de QUALEXA.

## Version 9.42

- Correction du branchement entre le portail modulaire et le runtime historique Q-Logbook : exposition explicite de `window.enterElogbook`.
- Le bouton « Ouvrir Q-Logbook » appelle désormais explicitement le point d’entrée historique après chargement du runtime.
- Ajout d’un message d’erreur console explicite si le point d’entrée n’est pas disponible.

## Version 9.41

- La déclaration de fin reçoit désormais le prochain identifiant séquentiel normal du même registre, via le compteur commun des opérations (même format que toute nouvelle déclaration).
- Suppression du suffixe spécifique « -F01 » : la déclaration de fin reste un enregistrement distinct, avec son propre identifiant, ses signatures et son workflow, tout en conservant le lien technique `parent_entry_id` vers la déclaration initiale.
- Le compteur séquentiel est incrémenté lors de la création de la déclaration de fin ; la déclaration initiale reste strictement inchangée.

## Version 9.40

- Clarification du cycle de vie des opérations non terminées et de leur déclaration de fin, avec codifications métier explicites : `operation_in_progress` et `operation_end`.
- Regroupement des fonctions de déclaration initiale non terminée et de déclaration de fin dans `js/06-operations-workflow.js`, avec commentaires explicites et codification de la déclaration de fin `-F01`.
- La déclaration de fin est créée comme un enregistrement distinct lié à la déclaration initiale ; aucune donnée de l'enregistrement initial n'est modifiée.
- Correction du registre principal : les colonnes Date fin et Heure fin de la déclaration initiale affichent toujours « En cours », même après la déclaration de fin. La ligne de déclaration de fin affiche ses propres date et heure.
- Correction de l'export CSV pour conserver la même séparation entre déclaration initiale et déclaration de fin.

## Version 9.39

- Suppression du champ « Date de début du suivi nettoyage » du formulaire de création d’équipement.
- Le statut initial de l’équipement reste sélectionné librement par l’utilisateur ; aucune échéance de nettoyage n’est calculée à la création.
- Le suivi de validité commence uniquement après un nettoyage majeur déclaré et vérifié AQ, à partir de sa date de fin (ou de sa date de réalisation si l’heure de fin est absente).
- Conservation des anciennes dates de suivi dans les enregistrements historiques, sans les utiliser comme point de départ pour les nouveaux équipements.
- Mise à jour des tests du domaine équipement et du calcul de validité nettoyage.

## Version 9.38

- Rétablissement de la zone de danger en mode développement uniquement, visible pour l’administrateur global.
- Réactivation des contrôles de sélection et d’exécution des actions de la zone de danger.
- Maintien d’un garde-fou dans la fonction d’exécution : aucune action destructive hors mode développement.
- Ajout de commentaires DEV ONLY demandant une réévaluation explicite de la zone avant le passage en production.

## Version 9.37

- Mise à jour du sous-titre du registre principal : « Registre des équipements et des opérations générales ».
- Renommage du domaine « Autres opérations historiques » en « Autres opérations ».
- Retrait du type « Line Clearance » de la liste des types d’opération.
- Mise à jour des tests du catalogue d’opérations et de la version affichée.

## Version 9.36

- Suppression du principe de catalogue préalable pour les réactifs et les pièces de rechange : les déclarations sont désormais créées directement dans leur registre de mouvements.
- Ajout dans chaque déclaration de la désignation, de la référence / du lot et de l’unité, en plus du type de mouvement, de la quantité et de la justification.
- Suppression des entrées de catalogue dans la navigation et du contrôle bloquant fondé sur la sélection d’un article préexistant.
- Le stock est suivi par désignation + référence/lot + unité + structure, à partir des mouvements vérifiés AQ ; une réception constitue l’entrée initiale en stock.
- Les anciennes fiches et références d’articles sont conservées dans les données afin de préserver l’historique des déclarations antérieures.

## Version 9.35

- Remplacement des boîtes de dialogue natives `prompt()` lors de la création d’un article par une fenêtre de saisie intégrée à QUALEXA Q-LOGBOOK.
- Le formulaire regroupe la désignation, la référence / le numéro de lot, l’unité de gestion, la quantité initiale et la structure de rattachement, avec contrôles des champs obligatoires et de la quantité.
- La création conserve la génération automatique du code article, l’audit trail et le calcul du stock à partir du stock initial et des mouvements vérifiés AQ.

## Version 9.34

- Ajout des catalogues distincts des réactifs et des pièces de rechange, avec création préalable des articles et stock initial.
- Ajout des registres de mouvements réactifs et pièces : article obligatoire, unité reprise de la fiche, quantité, motif et référence documentaire/intervention.
- Contrôle du stock disponible avant les sorties/consommations ; le stock restant est calculé à partir du stock initial et des mouvements vérifiés AQ.
- Les mouvements en brouillon ou non vérifiés AQ ne modifient pas le stock calculé. Les opérations annulées ne sont plus comptabilisées.
- Modification de l’unité bloquée après l’existence d’un mouvement afin de préserver l’historique des quantités.
- Ajout d’un paramètre d’accès indépendant au registre principal par entreprise et structure.

## Version 9.33

- Revue de cohérence v9.32 : création/modification d’équipement réservée au modérateur entreprise et à l’administrateur ; code équipement immuable.
- Annulation limitée au déclarant avant signature et à l’Assurance qualité après signature.
- Suppression logique des opérations désactivée ; suppressions globales des registres et équipements bloquées afin de préserver les données et leur historique.
- Import CSV d’opérations réservé à une migration qualifiée sous protocole approuvé ; le parcours de migration n’est pas encore disponible.
- Les exigences nécessitant une architecture serveur restent identifiées dans le plan d’actions de revue de cohérence.

## Version 9.32

- Enrichissement de la présentation Q-Logbook : périmètre étendu aux registres des équipements, au suivi des réactifs, des produits vrac et aux autres opérations pharmaceutiques.
- Ajout d’un aperçu illustratif combinant un registre électronique et une extraction PDF, avec une présentation des principales fonctionnalités : vérifications, signatures, audit trail, recherche et exports.
- Descriptions de la solution actualisées en français et en anglais.

## Version 9.31

- Mise en place du suivi incrémental des versions applicatives : la version affichée est désormais 9.31, après la version de référence 9.3.
- La version est synchronisée dans l’interface QUALEXA/Q-Logbook et dans les métadonnées des archives exportées.
- Règle de numérotation pour les prochaines mises à jour : 9.32, 9.33, 9.34, etc. L’historique des versions précédentes est conservé ci-dessous.

## Version 9.3

### Correctif — Référence temporelle de validité du nettoyage
- La validité du nettoyage majeur vérifié AQ est calculée à partir de `operation_end_at`, correspondant à la date/heure réelle de fin du nettoyage.
- La date de déclaration (`performed_at`) et la date de vérification AQ ne décalent pas le départ de validité.
- Les enregistrements historiques sans date de fin ne sont pas artificiellement datés à partir de leur date de début/déclaration ; le repli reste la date de début du suivi nettoyage de l’équipement.
- Ajout de tests de non-régression sur le calcul à partir de la fin réelle.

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


### Phase B — Rôles, signatures et comptes
- B1 : signature de réalisation limitée au déclarant initial par une fonction commune utilisée par les contrôles d’accès.
- B2 : déclaration limitée aux collaborateurs et AQ ; parcours AQ avec signature par mot de passe et contrôle de deux AQ actifs habilités sur la structure.
- B3 : annulation avec motif et confirmation du mot de passe ; annulation d’une opération déjà vérifiée AQ réservée à l’AQ.
- B4 : correction réservée au déclarant initial ; historique conserve les trois niveaux de signatures ; dates et durées revalidées.
- B5 : modérateur autorisé à gérer les équipements de toutes les structures de son entreprise.

- B6 : actions de compte fusionnées en Désactiver/Réactiver ; blocage temporaire après cinq échecs et déblocage par administrateur/modérateur.


### Phase C — Registres supplémentaires
- C1 : statut de l’opération dérivé des événements ; « Vérifiée AQ » uniquement lorsque tous les événements sont vérifiés AQ.
- C2 : séparation des rôles réalisateur, vérificateur structure et AQ final sur chaque événement.
- C3 : signatures d’événements réutilisant la modale de signature masquée ; déclaration de fin via une modale date/heure.
- C4 : mode A supprimé du parcours actif ; mode B conservé comme mode unique.

- C5 : files d’attente des événements supplémentaires ajoutées au tableau de bord ; statut opération recalculé à l’affichage et après chaque signature.
- C6 : le mode A est retiré des exports et de l’affichage actif ; les données historiques ne sont pas réécrites.


### Phase D — Import/export CSV (D1–D2)
- D1 : fonction commune `validateEntryInput` pour le formulaire et l’import CSV : matrice de types par structure, statuts équipement, nettoyage et dates.
- D2 : saisie tardive calculée automatiquement selon un seuil configurable par structure ; justification obligatoire ; suppression de la case manuelle.

- D3 : import CSV des opérations utilise le même validateur que le formulaire ; entreprise + code identifient l’équipement ; provenance et lot d’import enregistrés ; import historique systématiquement tardif.
- D4 : échappement CSV commun contre l’injection de formules ; valeurs numériques négatives conservées ; guillemets RFC4180 et retours à la ligne préservés.

- D4 correctif : expressions régulières CSV corrigées après contrôle syntaxique ; protection formule et reconnaissance JJ/MM/AAAA HH:MM opérationnelles.


### Phase D — Archives et liens (D3, D5)
- D3 : archive v4 complète (structures, registres, événements, compteurs, paramètres) ; export/import réservé admin ; suppression des mots de passe clairs ; validation du schéma ; rejet des comptes global_admin importés ; backup avant import ; fusion de l’audit et conservation des compteurs.
- D5 : liens équipement/opérations basés sur équipement_id + company_id, avec repli historique equipment_code + company_id ; aucun rapprochement sur le code seul.


### Phase E — Intégrité et suppression logique (E1, E7)
- E1 : suppression logique des registres et équipements ; motif et mot de passe obligatoires ; `all_data` limité à DEV_MODE avec backup préalable ; audit et compteurs conservés.
- E7 : KPI « Réalisées » exclut les opérations retournées pour correction ; éléments supprimés exclus des vues.

- E6 : migration idempotente des structure_id sur équipements, opérations, registres et événements ; les nouveaux enregistrements portent structure_id ; les habilitations utilisent l’identifiant de structure plutôt que le seul libellé.


### Phase E — Sauvegarde transactionnelle (E3, première tranche)
- E3 : `saveDB()` retourne un booléen, incrémente `db_revision`, restaure le dernier snapshot si l’écriture échoue ; détection de conflit entre onglets et refus d’écriture jusqu’au rechargement ; ajout du helper `commit(label, mutator)`.
- E4 : snapshots d’audit débarrassés des données binaires et paramètre `actor` explicite pour les tâches système.

- E4 : chaîne SHA-256 des événements d’audit et bouton de vérification ; les snapshots d’audit excluent les données binaires.

- E4 complément : les modifications utilisateur journalisent l’ancien état sans secret et indiquent explicitement `password_changed` ; les échecs de signature principale sont tracés.


### Phase E — Pièces jointes (E2)
- E2 : nouveaux fichiers stockés dans IndexedDB sous une clé id ; SHA-256 calculé à l’envoi ; localStorage ne conserve que les métadonnées ; compatibilité de lecture avec les anciennes pièces jointes en data URL.

- E4 tests : tests automatisés de création/vérification de la chaîne SHA-256 et de retrait des données binaires des snapshots d’audit.


## V1.47.0 — grille unique et présentations flottantes
- Conservation d'une seule grille homogène de cartes de solutions sur la page d'accueil.
- Suppression de la seconde section détaillée qui répétait les solutions.
- Tous les boutons « Découvrir QUALEXA … » ouvrent désormais une fenêtre flottante commune, sur le modèle de la présentation Q-Logbook.
- La fenêtre affiche le résumé et les principales fonctionnalités de chaque solution, avec un statut explicite pour les modules en préparation.
- Fermeture par bouton, clic sur l'arrière-plan ou touche Échap ; styles adaptés aux petits écrans.


## QUALEXA Q-NETWORK V2.6.0 — profil professionnel et messagerie CORE
- Profil utilisateur : avatar (PNG/JPEG/WEBP, 2 Mo maximum), prénom, nom, téléphone et lien LinkedIn.
- E-mail du compte et entreprise affichés en lecture seule car gérés par CORE.
- Messagerie : boîte de réception, messages envoyés, marquage comme lu et formulaire de nouveau message.
- Les services de profil et de messagerie doivent être fournis par CORE via `window.QUALEXA_CORE_SERVICES`.
- Aucun stockage local ni faux envoi : les écritures restent désactivées tant que les API CORE authentifiées ne sont pas raccordées.
- Le serveur doit dériver l'expéditeur de la session, résoudre les destinataires QUALEXA et garantir la confidentialité entre participants.

## Documentation des modules — 22 décembre 2026
- Ajout d'un index documentaire commun dans `docs/modules/README.md`.
- Ajout des fiches d'état CORE, Q-LOGBOOK, Q-DEVI, Q-CAPA, Q-CLEAN, Q-RISKI, Q-ACADEMIE et Q-NETWORK.
- Documentation explicite des fonctions présentes, du mode d'exécution, des limites de raccordement et des priorités de développement.
- Actualisation des notes Q-RISKI et Q-DEVI sur le mode local et les limites de persistance.
- Aucun changement Neon, Vercel ou déploiement.
