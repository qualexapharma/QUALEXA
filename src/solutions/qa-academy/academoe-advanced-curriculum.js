/**
 * QUALEXA ACADEMIE — parcours spécialisés complémentaires.
 * Version du catalogue : 1.7.0
 * Références : autorités et organismes normatifs officiels ; vérifier l'applicabilité locale.
 */
const lesson = (id, chapter, title, content) => ({ id, chapter, subchapter: chapter, title, content, resources: [] });
const question = (question, choices, answer) => ({ question, choices, answer });
const refs = {
  gmp: { title: "Commission européenne — EudraLex Volume 4 (BPF)", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" },
  who: { title: "OMS — Bonnes pratiques de fabrication", url: "https://www.who.int/teams/health-product-policy-and-standards/standards-and-specifications/norms-and-standards/gmp" },
  q9: { title: "ICH Q9(R1) — Quality Risk Management", url: "https://ich.org/guidelines/q9/" },
  q10: { title: "ICH Q10 — Pharmaceutical Quality System", url: "https://ich.org/guidelines/q10/" },
  q8: { title: "ICH Q8(R2) — Pharmaceutical Development", url: "https://ich.org/guidelines/q8/" },
  pics: { title: "PIC/S — Publications et guide GMP", url: "https://picscheme.org/en/publications" },
  fdaOos: { title: "FDA — Investigating OOS Test Results", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/investigating-out-specification-oos-test-results-pharmaceutical-production" },
  fdaDi: { title: "FDA — Data Integrity and Compliance With Drug CGMP", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/data-integrity-and-compliance-drug-cgmp-questions-and-answers" }
};
const makeCourse = (n, title, domain, level, duration, objective, description, outcomes, prerequisites, references, caseTitle, scenario, tasks, correction, lessons, quiz) => ({
  id: "academoe-aq-" + String(n).padStart(2, "0"), title: String(n).padStart(2, "0") + " — " + title,
  domain, level, duration, passingScore: 75, objective, description, status: "published",
  outcomes, prerequisites, references, caseStudy: { title: caseTitle, scenario, tasks, correction }, lessons, quiz
});

export const ACADEMIE_ADVANCED_CURRICULUM = Object.freeze([
  makeCourse(15, "Gestion des risques qualité selon ICH Q9(R1)", "Gestion des risques", "Avancé", "8 h",
    "Construire une démarche de gestion des risques qualité fondée sur la connaissance scientifique, la protection du patient et la proportionnalité des moyens.",
    "Formation appliquée à l'identification des dangers, l'analyse, l'évaluation, la maîtrise, la communication et la revue des risques.",
    ["Définir le problème et le contexte du risque.", "Choisir une méthode proportionnée.", "Documenter les hypothèses et incertitudes.", "Relier les décisions au risque patient et à la disponibilité du médicament."],
    "Connaissance des BPF et des processus qualité.",
    [refs.q9, refs.q10, refs.gmp, refs.who],
    "Risque de contamination croisée lors d'un changement de produit",
    "Une campagne multi-produits présente un signal de résidu après nettoyage. Les résultats disponibles sont incomplets et le calendrier de production est contraint.",
    ["Décrire le danger, les produits et les personnes potentiellement exposés.", "Lister les données nécessaires avant de coter le risque.", "Justifier les critères de gravité, probabilité et détectabilité utilisés.", "Définir les mesures de maîtrise, le risque résiduel et les conditions de réexamen."],
    "Une analyse défendable explicite le contexte, les connaissances disponibles, les incertitudes, les critères et les approbations. La cotation n'est pas universelle : la méthode doit être adaptée et la décision reliée à la protection du patient. Le risque résiduel et les déclencheurs de réévaluation sont documentés.",
    [
      lesson("aq15-l1","Cadrage","Définir le problème et le contexte","Décrire clairement le problème, le périmètre, le produit, le procédé, les étapes du cycle de vie et les décisions à prendre. Identifier les parties prenantes et les données disponibles. Une question mal définie conduit à une analyse de risque peu utile."),
      lesson("aq15-l2","Analyse","Identifier les dangers et scénarios","Distinguer danger, situation dangereuse, dommage potentiel et scénario d'exposition. Utiliser les connaissances produit/procédé, historiques, réclamations, déviations, données de surveillance et avis d'experts. Signaler les lacunes de connaissance."),
      lesson("aq15-l3","Évaluation","Choisir et appliquer les outils","ICH Q9(R1) présente des principes et des exemples d'outils, notamment AMDEC, HACCP, arbre de défaillance et classement des risques. Le choix dépend de la question, des données et de la complexité. Éviter les scores artificiellement précis."),
      lesson("aq15-l4","Maîtrise","Réduire, accepter et communiquer","Définir les options de maîtrise, comparer leurs effets et documenter les décisions. L'effort, la formalité et la documentation doivent être proportionnés au risque. Communiquer les conclusions aux personnes qui prennent ou exécutent les décisions."),
      lesson("aq15-l5","Revue","Surveiller le risque résiduel","Préciser les indicateurs, limites, responsabilités, événements déclencheurs et dates de revue. Réexaminer l'analyse lorsqu'une donnée nouvelle, un changement ou un signal remet en cause les hypothèses initiales.")
    ],
    [
      question("Quel principe guide la gestion du risque qualité ?",["Le score le plus élevé possible","La connaissance scientifique et la protection du patient","La réduction des coûts uniquement"],1),
      question("Quand choisir une méthode d'analyse ?",["Selon le contexte, les données et la complexité","Toujours utiliser la même matrice","Après avoir conclu"],0),
      question("Que faire d'une incertitude importante ?",["La masquer dans le score","La documenter et décider comment la réduire ou la surveiller","La remplacer par une supposition"],1),
      question("Que doit préciser la revue du risque ?",["Des déclencheurs, responsables et échéances","Uniquement une date de création","Seulement le nom du rédacteur"],0)
    ]),
  makeCourse(16, "Qualification des équipements, utilités et systèmes", "Qualification et validation", "Avancé", "10 h",
    "Comprendre le cycle de qualification et maintenir l'état qualifié des équipements et utilités critiques.",
    "Approche basée sur l'usage prévu, les exigences utilisateurs, l'analyse de risque, les essais documentés et la maîtrise des changements.",
    ["Définir l'usage prévu et les exigences.", "Distinguer qualification de conception, installation, opération et performance.", "Évaluer les écarts et leur impact.", "Maintenir l'état qualifié."],
    "Notions de BPF, équipements et documentation technique.",
    [refs.gmp, refs.q9, refs.q10, refs.who],
    "Remplacement d'un capteur sur une utilité critique",
    "Un capteur de température est remplacé après panne. Le fournisseur propose un modèle présenté comme équivalent, mais les plages et caractéristiques diffèrent légèrement.",
    ["Identifier les exigences fonctionnelles et métrologiques.", "Évaluer les impacts sur la qualification et les données historiques.", "Définir les vérifications et essais avant remise en service.", "Préciser les preuves et approbations attendues."],
    "La remise en service ne repose pas sur la seule affirmation d'équivalence du fournisseur. Comparer les spécifications, l'usage prévu, la plage, la précision, l'installation, l'étalonnage et les alarmes. Déterminer les essais selon le risque, documenter les résultats et approuver le retour à l'état maîtrisé.",
    [
      lesson("aq16-l1","Stratégie","Usage prévu et criticité","Décrire la fonction, les produits/processus impactés et les exigences critiques. La criticité guide l'étendue de qualification et la profondeur des essais."),
      lesson("aq16-l2","Conception","Exigences utilisateurs et conception","Les exigences utilisateurs doivent être vérifiables, traçables et reliées aux risques. Examiner les matériaux, capacités, interfaces, alarmes, nettoyage, maintenance et données."),
      lesson("aq16-l3","Qualification","DQ, IQ, OQ et PQ","La conception, l'installation, le fonctionnement et la performance sont vérifiés selon une stratégie documentée. Les acronymes et livrables doivent être adaptés au référentiel et à la procédure du site."),
      lesson("aq16-l4","Exécution","Protocoles, écarts et preuves","Les protocoles définissent prérequis, responsabilités, méthodes, critères d'acceptation et traitement des écarts. Les données brutes et preuves sont conservées ; toute déviation est évaluée avant conclusion."),
      lesson("aq16-l5","Maintien","État qualifié et requalification","Maintenance, étalonnage, alarmes, incidents, changements et tendances alimentent le maintien de l'état qualifié. La requalification est fondée sur le risque et les changements réels, non sur une périodicité aveugle.")
    ],
    [
      question("Quel élément définit la profondeur de qualification ?",["L'usage prévu et le risque","Le prix de l'équipement","La préférence du fournisseur"],0),
      question("Les critères d'acceptation doivent être :",["Définis avant l'exécution","Choisis après lecture des résultats","Modifiés pour obtenir un succès"],0),
      question("Un équipement modifié doit faire l'objet :",["D'une analyse d'impact et d'une décision documentée","D'une remise en service automatique","D'une simple information orale"],0),
      question("Le maintien de l'état qualifié comprend :",["Maintenance, étalonnage, changements et surveillance","Uniquement le certificat initial","Uniquement une inspection visuelle"],0)
    ]),
  makeCourse(17, "Validation du nettoyage et maîtrise des résidus", "Validation et maîtrise de la contamination", "Avancé", "9 h",
    "Élaborer une stratégie scientifiquement justifiée de validation du nettoyage et de surveillance continue.",
    "Sélection des équipements, produits worst-case, limites justifiées, prélèvements, méthodes analytiques, récupération et maintien de l'état validé.",
    ["Définir le périmètre et les équipements.", "Justifier les produits worst-case et les limites.", "Choisir les méthodes et prélèvements.", "Interpréter les résultats et surveiller les tendances."],
    "Connaissance des BPF, de la production et des opérations de nettoyage.",
    [refs.gmp, refs.who, refs.q9, refs.pics],
    "Résultat de prélèvement supérieur au critère après nettoyage",
    "Un prélèvement de surface dépasse le critère établi après nettoyage. L'équipement n'a pas encore été utilisé pour le lot suivant.",
    ["Sécuriser l'équipement et préserver les données.", "Vérifier méthode, prélèvement, récupération et calcul.", "Évaluer les produits, lots et surfaces concernés.", "Définir investigation, décision d'utilisation et suivi de tendance."],
    "La décision doit suivre la procédure approuvée et reposer sur les données. Vérifier l'identité du prélèvement, la méthode, la récupération, les calculs, les limites et les conditions opératoires. Ne pas répéter les prélèvements pour sélectionner un résultat favorable. Documenter l'impact et les conditions de remise en service.",
    [
      lesson("aq17-l1","Stratégie","Périmètre et équipements","Définir les équipements, surfaces en contact, trains d'équipements, produits et séquences. Documenter les scénarios de transfert et les interfaces."),
      lesson("aq17-l2","Justification","Worst-case et limites","La sélection worst-case doit être argumentée à partir des propriétés des produits, de la solubilité, de la toxicité, de la difficulté de nettoyage et de la campagne. Toute limite doit avoir une justification scientifique et réglementaire applicable."),
      lesson("aq17-l3","Échantillonnage","Swab, rinçage et récupération","Choisir les prélèvements selon la géométrie, l'accès et la représentativité. Démontrer la récupération et l'adéquation de la méthode analytique aux niveaux attendus."),
      lesson("aq17-l4","Évaluation","Résultats, écarts et décision","Vérifier les données brutes, calculs, unités, facteurs de dilution et critères. Investiguer les résultats inattendus et évaluer l'impact sur les produits et campagnes potentiellement concernés."),
      lesson("aq17-l5","Maintien","Surveillance et revalidation","La surveillance continue combine résultats, écarts, changements, maintenance et tendances. Réévaluer la stratégie lorsque les produits, procédés, équipements ou connaissances changent.")
    ],
    [
      question("Le choix du worst-case doit être :",["Justifié par des critères scientifiques","Basé uniquement sur le produit le plus fabriqué","Identique pour tous les sites"],0),
      question("La récupération d'un prélèvement sert à :",["Évaluer la capacité de la méthode à récupérer le résidu","Remplacer la limite d'acceptation","Éviter la validation analytique"],0),
      question("Un résultat hors critère impose :",["Une investigation documentée et une évaluation d'impact","Une répétition jusqu'à conformité","La suppression du résultat"],0),
      question("La stratégie doit être revue en cas de :",["Changement pertinent ou nouvelles données","Changement de couleur du formulaire","Aucun événement"],0)
    ]),
  makeCourse(18, "Audits internes et conduite des entretiens", "Audits et conformité", "Intermédiaire", "7 h",
    "Préparer, conduire, documenter et suivre un audit qualité fondé sur des preuves objectives.",
    "Programme d'audit, approche processus et risques, échantillonnage, entretiens, constats, rapport et suivi des actions.",
    ["Définir objectifs, critères et périmètre.", "Préparer un plan et un échantillonnage.", "Conduire des entretiens factuels.", "Rédiger des constats traçables et suivre les actions."],
    "Connaissance de base du système qualité et des activités auditées.",
    [refs.gmp, refs.q10, refs.pics, refs.who],
    "Audit : enregistrements complétés après l'opération",
    "Plusieurs dossiers montrent des heures de saisie identiques en fin de poste, alors que les opérations sont réalisées sur plusieurs heures.",
    ["Décrire les preuves observées sans présumer de l'intention.", "Identifier les exigences et processus à examiner.", "Élargir l'échantillonnage de façon justifiée.", "Formuler un constat et les éléments à vérifier en suivi."],
    "Un constat solide relie un critère explicite à une preuve vérifiable et à un périmètre défini. Les entretiens servent à comprendre le processus, pas à substituer des opinions aux preuves. La conclusion doit rester proportionnée aux éléments collectés.",
    [
      lesson("aq18-l1","Préparation","Programme et objectifs","Le programme d'audit est fondé sur le risque, les résultats antérieurs, les changements et l'importance des processus. Définir objectifs, critères, périmètre, équipe et indépendance."),
      lesson("aq18-l2","Préparation","Plan et échantillonnage","Le plan identifie les activités, interlocuteurs, documents et plages à examiner. L'échantillonnage est justifié et élargi lorsque les éléments indiquent un signal ou une variabilité."),
      lesson("aq18-l3","Terrain","Entretiens et observation","Poser des questions ouvertes, écouter, recouper avec les documents et observer les pratiques réelles. Noter les faits, dates, références et éléments vérifiables."),
      lesson("aq18-l4","Constats","Évaluer les preuves et rédiger","Un constat décrit l'exigence, la preuve et l'écart. Distinguer observation, non-conformité et opportunité d'amélioration selon les règles du programme. Éviter les jugements personnels."),
      lesson("aq18-l5","Suivi","Rapport et efficacité des réponses","Le rapport présente périmètre, méthode, constats et conclusion. Les réponses sont évaluées selon causes, actions, échéances et preuves. Le suivi vérifie la mise en œuvre et, si prévu, l'efficacité.")
    ],
    [
      question("Un constat d'audit doit s'appuyer sur :",["Des preuves objectives et un critère identifié","Une impression personnelle","Une rumeur"],0),
      question("L'échantillonnage doit être :",["Justifié par le risque et les objectifs","Toujours limité à un dossier","Choisi pour confirmer une conclusion"],0),
      question("Lors d'un entretien, l'auditeur doit :",["Écouter et recouper les réponses avec les preuves","Suggérer la réponse attendue","Éviter les observations"],0),
      question("Le suivi d'une action vérifie :",["La réponse, les preuves et l'efficacité si applicable","Seulement la date de clôture","Le nombre de réunions"],0)
    ]),
  makeCourse(19, "Réclamations qualité, défauts produit et rappels", "Gestion des défauts qualité", "Avancé", "8 h",
    "Évaluer les réclamations qualité et organiser une réponse documentée, coordonnée et proportionnée au risque.",
    "Réception et triage, investigation, traçabilité des lots, évaluation du risque, escalade, communication et suivi des tendances.",
    ["Qualifier une réclamation et préserver les éléments.", "Évaluer le risque et l'étendue.", "Coordonner les fonctions concernées.", "Documenter les décisions et tendances."],
    "Connaissance des produits, de la distribution et du système qualité.",
    [refs.gmp, refs.who, refs.q9, refs.q10],
    "Réclamation pour défaut d'intégrité du conditionnement",
    "Un client signale un emballage primaire endommagé. Le numéro de lot est lisible, mais les conditions de transport ne sont pas encore connues.",
    ["Enregistrer et préserver l'échantillon et les informations.", "Évaluer la gravité et les lots/clients potentiellement concernés.", "Identifier les investigations et parties prenantes.", "Définir les critères d'escalade et de décision."],
    "La réclamation doit être tracée, évaluée et investiguée avec les éléments disponibles. L'échantillon, les photographies, l'emballage, les conditions de transport et les données de distribution sont utiles. Les décisions de blocage, notification ou rappel suivent les responsabilités et exigences locales ; le cours ne remplace pas les procédures approuvées.",
    [
      lesson("aq19-l1","Réception","Enregistrer et qualifier","Capturer produit, lot, marché, client, description, date, gravité apparente et pièces jointes. Distinguer plainte qualité, événement médical et demande commerciale, puis orienter selon les procédures."),
      lesson("aq19-l2","Évaluation","Risque patient et étendue","Évaluer le défaut potentiel, la probabilité, la gravité et l'exposition. Rechercher les lots, sites, marchés, clients et périodes concernés. Documenter les incertitudes et réévaluer à mesure que les faits arrivent."),
      lesson("aq19-l3","Investigation","Échantillons et chaîne d'information","Préserver l'échantillon, les photographies, l'emballage et les données de transport. Examiner fabrication, contrôle, conditionnement, stockage et distribution. Assurer la traçabilité des échanges."),
      lesson("aq19-l4","Décision","Escalade et communication","Les décisions de blocage, notification aux autorités, communication client ou rappel sont prises par les fonctions autorisées selon les obligations locales. Définir les seuils d'escalade et documenter la justification."),
      lesson("aq19-l5","Amélioration","Tendances et CAPA","Analyser fréquence, gravité, récurrence, lots et causes communes. Relier les actions aux causes démontrées et suivre leur efficacité. Partager les enseignements avec les processus concernés.")
    ],
    [
      question("Quel élément doit être préservé dès la réception ?",["Les preuves et informations disponibles","Uniquement l'avis commercial","Aucun élément avant clôture"],0),
      question("L'analyse d'étendue recherche :",["Lots, marchés, clients, sites et périodes concernés","Uniquement le dernier lot","Seulement le fournisseur"],0),
      question("Qui décide d'un rappel ?",["Les fonctions autorisées selon les procédures et exigences applicables","Le premier interlocuteur sans escalade","Le client seul"],0),
      question("Les tendances de réclamations servent à :",["Identifier des signaux et causes communes","Remplacer les investigations","Éviter les CAPA"],0)
    ]),
  makeCourse(20, "Revue qualité produit et analyse des tendances", "Pilotage du système qualité", "Avancé", "8 h",
    "Structurer une revue périodique des données qualité pour évaluer la cohérence et la maîtrise du procédé.",
    "Données de production et contrôle, déviations, OOS/OOT, CAPA, changements, stabilité, réclamations, fournisseurs et conclusions.",
    ["Définir le périmètre et la période.", "Vérifier la qualité et la complétude des données.", "Analyser les tendances et signaux.", "Produire des conclusions et actions suivies."],
    "Connaissance des procédés, données de production et contrôle qualité.",
    [refs.gmp, refs.q10, refs.q9, refs.who],
    "Tendance défavorable sans dépassement de spécification",
    "Plusieurs lots montrent une dérive progressive d'un paramètre de procédé, sans dépassement des limites d'acceptation.",
    ["Vérifier la fiabilité et la complétude des données.", "Choisir les analyses de tendance adaptées.", "Évaluer le risque et les lots concernés.", "Formuler une conclusion et des actions proportionnées."],
    "L'absence de dépassement ne suffit pas à conclure à l'absence de signal. Examiner la tendance, la variabilité, les changements et les données comparables. Les conclusions doivent expliciter les limites de l'analyse et déclencher une investigation si les critères du système le prévoient.",
    [
      lesson("aq20-l1","Périmètre","Données et période de revue","Définir le produit, le procédé, la période, les lots et les sources. Vérifier la cohérence des identifiants, unités, méthodes et règles d'inclusion."),
      lesson("aq20-l2","Données","Complétude et fiabilité","Identifier les données manquantes, doublons, changements de méthode et limites de comparabilité. La qualité de l'analyse dépend de la qualité et de la traçabilité des données sources."),
      lesson("aq20-l3","Analyse","Tendances et variabilité","Examiner moyenne, dispersion, évolution temporelle, événements et changements. Choisir les outils statistiques en fonction du volume, de la distribution et de la question ; éviter de surinterpréter de petits échantillons."),
      lesson("aq20-l4","Conclusion","Signaux et décisions","Distinguer conformité aux limites, stabilité du procédé et tendance défavorable. Documenter le raisonnement, les limites, le risque et les décisions d'escalade."),
      lesson("aq20-l5","Suivi","Actions et revue suivante","Attribuer les actions, responsables, délais et critères de suivi. Vérifier à la revue suivante si les signaux se sont résorbés et si les actions ont produit l'effet attendu.")
    ],
    [
      question("Une tendance peut être utile :",["Avant même un dépassement de spécification","Uniquement après un rappel","Seulement si toutes les données sont identiques"],0),
      question("Avant l'analyse, il faut vérifier :",["La comparabilité, les unités et la complétude","Uniquement la couleur du graphique","La conclusion attendue"],0),
      question("Une revue efficace doit produire :",["Des conclusions et décisions suivies","Un tableau sans interprétation","Une simple archive"],0),
      question("La comparaison de données exige :",["D'évaluer les méthodes et conditions de collecte","De supposer qu'elles sont identiques","D'ignorer les changements"],0)
    ]),
  makeCourse(21, "Gestion des fournisseurs et sous-traitants critiques", "Qualité fournisseurs", "Intermédiaire", "7 h",
    "Mettre en place une qualification et une surveillance des fournisseurs proportionnées à la criticité des biens et services.",
    "Segmentation, évaluation initiale, audits, qualité contractuelle, suivi de performance, changements et requalification.",
    ["Classer les fournisseurs selon le risque.", "Définir une évaluation initiale adaptée.", "Formaliser les responsabilités qualité.", "Surveiller les performances et changements."],
    "Connaissance des achats, de la qualité et des flux d'approvisionnement.",
    [refs.gmp, refs.q9, refs.q10, refs.pics],
    "Fournisseur critique annonce un changement de site",
    "Un fournisseur d'une matière première critique informe l'entreprise d'un transfert de production vers un autre site.",
    ["Évaluer la criticité et les obligations contractuelles.", "Identifier les documents et données à obtenir.", "Définir les évaluations, essais ou audits nécessaires.", "Déterminer les conditions d'acceptation et de suivi."],
    "Le changement de site doit être évalué avant mise en œuvre selon les exigences contractuelles et réglementaires applicables. Examiner le système qualité, les procédés, les contrôles, la traçabilité, les autorisations et les risques de continuité. La décision et les vérifications sont documentées.",
    [
      lesson("aq21-l1","Segmentation","Criticité et stratégie fournisseur","Classer les biens et services selon leur impact potentiel sur la qualité, la sécurité et la disponibilité. Définir une stratégie proportionnée plutôt qu'une approche identique pour tous."),
      lesson("aq21-l2","Qualification","Évaluation initiale","Examiner capacité technique, système qualité, conformité, historique, traçabilité et maîtrise des sous-traitants. Déterminer les preuves documentaires, questionnaires, audits ou essais utiles."),
      lesson("aq21-l3","Contrats","Accords qualité et responsabilités","Définir responsabilités, spécifications, changements, déviations, réclamations, audits, données, sous-traitance et notification. Les accords doivent être cohérents avec les contrats et exigences applicables."),
      lesson("aq21-l4","Surveillance","Performance et signaux","Suivre non-conformités, retards critiques, réclamations, changements, résultats de contrôle et qualité des réponses. Les indicateurs sont interprétés avec le contexte et la criticité."),
      lesson("aq21-l5","Changements","Requalification et sortie","Évaluer les changements de site, procédé, matière, méthode ou sous-traitant. Définir les vérifications avant approbation, les conditions de transition et les critères de suspension ou de sortie.")
    ],
    [
      question("La profondeur de qualification dépend :",["De la criticité et du risque","Du seul volume d'achat","De la proximité géographique"],0),
      question("Un accord qualité doit clarifier :",["Les responsabilités et notifications qualité","Uniquement les prix","Seulement les coordonnées"],0),
      question("Un changement de site fournisseur doit être :",["Évalué et approuvé selon le processus applicable","Accepté automatiquement","Ignoré si le fournisseur est connu"],0),
      question("La surveillance fournisseur utilise :",["Des données de performance et des signaux qualité","Uniquement les factures","Une évaluation initiale jamais revue"],0)
    ])
]);
