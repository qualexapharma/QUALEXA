/**
 * QUALEXA ACADEMOE — catalogue pédagogique AQ pharmaceutique.
 * Version du contenu : 1.4.0
 * Les contenus sont des supports de formation et doivent être adaptés
 * aux textes applicables, aux procédures approuvées et au contexte du site.
 */
export const ACADEMOE_CURRICULUM_VERSION = "1.4.0";

const lesson = (id, chapter, subchapter, title, content) => ({ id, chapter, subchapter, title, content, resources: [] });
const question = (question, choices, answer) => ({ question, choices, answer });

export const ACADEMOE_CURRICULUM = Object.freeze([
  {
    id: "academoe-aq-01", title: "01 — Fondamentaux de l’Assurance Qualité pharmaceutique et BPF",
    domain: "Assurance qualité", level: "Fondamental", duration: "12 à 14 h", passingScore: 70,
    objective: "Comprendre les BPF, les responsabilités et l’architecture du système qualité pharmaceutique sur le cycle de vie du médicament.",
    description: "Parcours d’introduction complet au rôle de l’AQ, aux BPF, au Pharmaceutical Quality System, à la culture qualité et à la surveillance de la performance.",
    status: "published",
    outcomes: ["Expliquer comment le système qualité protège le patient.", "Distinguer AQ, QC, production et responsabilités réglementaires.", "Décrire les processus essentiels du PQS.", "Analyser un événement qualité avec une approche fondée sur les risques."],
    prerequisites: "Connaissances générales de l’environnement pharmaceutique recommandées.",
    references: [
      { title: "ICH Q10 — Pharmaceutical Quality System", url: "https://ich.org/page/quality-guidelines" },
      { title: "EudraLex Volume 4 — EU GMP Guidelines", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" },
      { title: "WHO — Good Manufacturing Practices", url: "https://www.who.int/teams/health-product-policy-and-standards/standards-and-specifications/norms-and-standards/gmp" },
      { title: "PIC/S — Publications and GMP Guide", url: "https://picscheme.org/en/publications" }
    ],
    caseStudy: { title: "Particules visibles en conditionnement", scenario: "Une particule est observée sur une unité pendant le conditionnement. Le lot est en cours de fabrication et plusieurs lots ont utilisé la même ligne.", tasks: ["Décrire les actions immédiates et le périmètre à sécuriser.", "Lister les sources possibles sans conclure prématurément.", "Définir les preuves et contrôles nécessaires avant décision.", "Proposer les critères de reprise et de clôture de l’événement."], correction: "La correction attendue couvre la sécurisation de l’opération selon le risque, la mise en quarantaine du périmètre potentiellement affecté, la préservation des échantillons et données, puis une investigation des sources possibles et des critères documentés de reprise." },
    lessons: [
      lesson("aq01-l1","Fondements","Protection du patient","La qualité pharmaceutique et le risque patient","La qualité pharmaceutique vise à garantir qu’un médicament est adapté à son usage prévu, répond à ses spécifications et est fabriqué de manière maîtrisée. Elle couvre l’identité, le dosage, la pureté, la sécurité microbiologique, la stabilité et la disponibilité. Un défaut peut provenir d’une conception insuffisante, d’un procédé instable, d’une contamination, d’une erreur documentaire ou d’une défaillance de distribution. Le contrôle du produit fini est indispensable mais ne remplace pas la maîtrise du procédé. La qualité doit être intégrée dès le développement, puis maintenue pendant la fabrication, la libération, le stockage et la distribution."),
      lesson("aq01-l2","Fondements","Fonctions et responsabilités","AQ, contrôle qualité et opérations","L’Assurance Qualité établit et surveille le système, organise la prévention, la gestion des événements et l’amélioration. Le Contrôle Qualité réalise les prélèvements et essais, maîtrise les méthodes et produit des résultats fiables. Production exécute les opérations selon les instructions approuvées et enregistre les faits au moment où ils se produisent. Ingénierie, supply chain, informatique et affaires réglementaires contribuent à la maîtrise de leurs processus. Les responsabilités doivent être documentées, comprises et cohérentes avec les exigences réglementaires nationales. La qualité ne peut pas être déléguée à une seule fonction."),
      lesson("aq01-l3","Système qualité","Architecture du PQS","Le Pharmaceutical Quality System selon ICH Q10","Le PQS relie politique qualité, responsabilités, gestion des connaissances, gestion des risques, documentation, déviations, CAPA, changements, qualification, validation, fournisseurs, surveillance et revue de direction. Il s’applique au cycle de vie du produit et doit être adapté à la taille et à la complexité de l’organisation. Les processus doivent avoir des propriétaires, des entrées, des sorties, des critères de performance et des mécanismes d’escalade. Les résultats des audits, réclamations, tendances analytiques et revues qualité doivent conduire à des décisions documentées."),
      lesson("aq01-l4","BPF","Personnel, locaux et équipements","Les piliers opérationnels des BPF","Les personnes doivent être formées et compétentes pour les tâches qui leur sont confiées. Les locaux et flux doivent limiter les confusions et contaminations. Les équipements doivent être adaptés, entretenus, étalonnés et qualifiés selon leur usage. Les matières et fournisseurs sont contrôlés selon leur criticité. Les instructions doivent être disponibles au point d’utilisation et les enregistrements doivent refléter l’activité réelle. Les écarts sont signalés rapidement, évalués et investigués. Les contrôles doivent être cohérents avec les risques du produit et du procédé."),
      lesson("aq01-l5","Pilotage","Culture qualité et performance","Leadership, indicateurs et amélioration","La direction définit les objectifs, fournit les ressources et examine la performance du système. Une culture qualité encourage le signalement précoce, la transparence et l’apprentissage, sans banaliser les écarts. Les indicateurs peuvent couvrir déviations, récurrences, CAPA, OOS/OOT, réclamations, audits, formation et fournisseurs. Un indicateur isolé ne suffit pas : il faut analyser les tendances, la gravité, le contexte et les causes communes. La revue de direction doit produire des décisions, des responsables, des ressources et des échéances.")
    ],
    quiz: [
      question("Quel principe décrit le mieux l’objectif du PQS ?",["Remplacer les contrôles analytiques","Organiser la maîtrise des processus et des risques sur le cycle de vie","Garantir uniquement la conformité des documents"],1),
      question("Qui est responsable de la qualité au quotidien ?",["Uniquement le département AQ","Chaque fonction pour les activités dont elle a la responsabilité","Uniquement le responsable de production"],1),
      question("Pourquoi le contrôle final ne suffit-il pas ?",["Il ne détecte pas nécessairement toutes les défaillances du procédé","Il est facultatif","Il remplace la qualification"],0),
      question("Que doit produire une revue de direction efficace ?",["Un classement des employés","Des décisions, ressources et actions suivies","Une simple liste de KPI"],1)
    ]
  },
  {
    id: "academoe-aq-02", title: "02 — Documentation qualité et intégrité des données",
    domain: "Documentation et data integrity", level: "Intermédiaire", duration: "7 h", passingScore: 70,
    objective: "Maîtriser le cycle de vie documentaire, les bonnes pratiques d’enregistrement et les principes ALCOA+ pour les données papier et électroniques.",
    description: "Formation approfondie sur SOP, dossiers de lot, données brutes, métadonnées, audit trail, habilitations, archivage et gouvernance des systèmes informatisés.",
    status: "published",
    outcomes: ["Structurer un système documentaire maîtrisé.", "Corriger un enregistrement sans masquer l’original.", "Appliquer ALCOA+.", "Identifier les risques des systèmes hybrides et informatisés."],
    prerequisites: "Connaissance de base des BPF et des activités documentées.",
    references: [
      { title: "EU GMP Volume 4 — Chapter 4 Documentation and Annex 11", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" },
      { title: "FDA — Data Integrity and Compliance With Drug CGMP", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/data-integrity-and-compliance-drug-cgmp-questions-and-answers" },
      { title: "PIC/S — Publications and GMP Guide", url: "https://picscheme.org/en/publications" },
      { title: "WHO — Quality assurance of pharmaceuticals", url: "https://www.who.int/publications/i/item/9789240099425" }
    ],
    caseStudy: { title: "Résultat chromatographique initial non présenté", scenario: "Un rapport analytique conforme est joint au dossier, mais une séquence instrumentale antérieure contient un résultat atypique qui n’apparaît pas dans le rapport final.", tasks: ["Identifier les données sources et métadonnées à préserver.", "Définir la revue d’audit trail nécessaire.", "Évaluer l’impact sur le résultat et les lots concernés.", "Proposer les actions de confinement et d’investigation."], correction: "La correction attendue consiste à préserver les fichiers natifs, métadonnées, séquences complètes, méthodes, paramètres, audit trails et journaux instrument. Comparer la chronologie, évaluer l’étendue et ne pas invalider une donnée sans cause démontrée." },
    lessons: [
      lesson("aq02-l1","Système documentaire","Architecture et cycle de vie","Hiérarchie documentaire et maîtrise des versions","Le système documentaire peut comprendre politique qualité, manuel, procédures, instructions, spécifications, protocoles, formulaires et enregistrements. Chaque document doit avoir un propriétaire, un identifiant, une version, une date d’entrée en vigueur et des approbations définies. Le cycle de vie inclut création, revue, approbation, diffusion, formation, révision, retrait, archivage et destruction autorisée. Les versions obsolètes doivent être retirées des points d’utilisation tout en restant conservées lorsque leur historique doit être disponible."),
      lesson("aq02-l2","Système documentaire","Rédaction et enregistrements","SOP et bonnes pratiques de documentation","Une SOP précise l’objet, le champ, les responsabilités, les définitions, les étapes, les critères, les exceptions et les enregistrements associés. Les instructions doivent être compréhensibles par l’utilisateur réel. Les enregistrements sont réalisés au moment de l’activité, lisiblement et de façon durable. Les blancs, corrections, transcriptions et annexes doivent être maîtrisés. Une procédure approuvée mais non appliquée ne démontre pas la maîtrise du processus."),
      lesson("aq02-l3","Intégrité des données","ALCOA+","Attribution, lisibilité, contemporanéité et complétude","ALCOA signifie Attributable, Legible, Contemporaneous, Original et Accurate. Le complément « + » couvre notamment Complete, Consistent, Enduring et Available. Une donnée doit être attribuable à son auteur, lisible, enregistrée au moment de l’activité, conservée comme donnée originale ou copie vérifiée et exacte. Elle doit aussi être complète, cohérente, durable et disponible pendant toute la période requise. Ces principes concernent les données papier, électroniques et hybrides."),
      lesson("aq02-l4","Données électroniques","Données brutes, métadonnées et audit trail","Les données brutes et métadonnées","Les données brutes sont les données sources définies pour le processus et le système concernés. Les métadonnées donnent le contexte : identité, date/heure, méthode, instrument, paramètres, unité et relation entre fichiers. L’audit trail conserve les événements pertinents de création, modification, suppression ou approbation. Sa revue doit être définie par procédure, fondée sur le risque et réalisée par des personnes compétentes. Une impression ou un PDF peut ne pas contenir toutes les métadonnées nécessaires à la reconstruction de l’activité."),
      lesson("aq02-l5","Gouvernance","Accès, archivage et incidents","Contrôles du système et conservation","Les comptes doivent être individuels lorsque l’attribution personnelle est requise. Les droits suivent le besoin métier et font l’objet de revues périodiques. Les privilèges administrateur sont limités et surveillés. Sauvegarde, restauration, archivage et retrait du système sont des activités distinctes. Les restaurations doivent être testées. En cas de suspicion d’altération, préserver les données, limiter les accès si nécessaire, documenter les faits et évaluer l’étendue sans présumer de l’intention.")
    ],
    quiz: [
      question("Que signifie « contemporaneous » dans ALCOA ?",["Donnée enregistrée au moment de l’activité","Donnée réécrite en fin de mois","Donnée uniquement imprimée"],0),
      question("Comment corriger une erreur sur un enregistrement papier ?",["Effacer l’inscription","Masquer avec un correcteur","Préserver l’original lisible et tracer la correction selon la procédure"],2),
      question("Pourquoi les métadonnées sont-elles importantes ?",["Elles décorent le rapport","Elles donnent le contexte nécessaire à l’interprétation et à la reconstruction","Elles remplacent les données brutes"],1),
      question("Une sauvegarde est-elle suffisante sans test de restauration ?",["Oui, dans tous les cas","Non, la capacité de restauration doit être vérifiée","Oui, si le fichier porte un nom"],1)
    ]
  },
  {
    id: "academoe-aq-03", title: "03 — Déviations, OOS/OOT, investigations et CAPA",
    domain: "Opérations qualité", level: "Avancé", duration: "14 h", passingScore: 75,
    objective: "Conduire une investigation structurée et fondée sur les preuves, de la déclaration et du confinement jusqu’à la cause racine et l’efficacité des CAPA.",
    description: "Méthodes de triage, analyse d’impact, 5 Pourquoi, Ishikawa, OOS/OOT, analyse d’étendue, actions correctives et prévention des récurrences.",
    status: "published",
    outcomes: ["Qualifier un événement et organiser le confinement.", "Établir un plan d’investigation fondé sur les faits.", "Distinguer cause directe, contributive et racine.", "Définir et vérifier l’efficacité des CAPA."],
    prerequisites: "Connaissance des processus BPF et de la documentation qualité.",
    references: [
      { title: "FDA — Investigating Out-of-Specification (OOS) Test Results", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/investigating-out-specification-oos-test-results-pharmaceutical-production" },
      { title: "ICH Q9(R1) — Quality Risk Management", url: "https://ich.org/guidelines/q9/" },
      { title: "ICH Q10 — Pharmaceutical Quality System", url: "https://ich.org/page/quality-guidelines" },
      { title: "EU GMP Volume 4", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" }
    ],
    caseStudy: { title: "Rendement anormal sans dépassement de limite", scenario: "Le rendement d’un lot est nettement inférieur à la tendance historique, mais reste dans la plage d’acceptation interne. Aucun défaut n’est encore confirmé.", tasks: ["Définir le problème et les limites de l’investigation.", "Établir les actions immédiates et l’analyse d’étendue.", "Construire un Ishikawa et sélectionner des hypothèses testables.", "Définir les CAPA et les critères d’efficacité."], correction: "La correction attendue distingue confinement, analyse d’étendue, collecte de preuves et hypothèses testables. Les outils 5 Pourquoi et Ishikawa organisent les pistes ; les causes retenues doivent être confirmées. Les CAPA sont reliées aux causes et évaluées avec des critères prédéfinis." },
    lessons: [
      lesson("aq03-l1","Détection et triage","Qualification","Événement, déviation, OOS et OOT","Un événement est un fait qui nécessite une évaluation. Une déviation correspond à un écart par rapport à une exigence ou un état approuvé. OOS désigne un résultat hors spécification ; OOT un résultat inhabituel au regard d’une tendance ou d’un comportement attendu, même s’il respecte les limites. La qualification doit s’appuyer sur les faits et la procédure applicable. Enregistrer rapidement le produit, le lot, l’étape, l’équipement, l’heure, la source et les personnes concernées."),
      lesson("aq03-l2","Détection et triage","Confinement et impact","Actions immédiates et analyse d’étendue","Les actions immédiates visent à protéger le patient, le produit, les données et les preuves. Elles peuvent inclure arrêt d’opération, quarantaine, blocage informatique, préservation d’échantillons ou notification interne. Déterminer l’étendue : lots, périodes, lignes, équipements, produits, sites, fournisseurs et marchés. Évaluer gravité, exposition et incertitude. Les décisions de confinement et de levée doivent être documentées et autorisées selon les responsabilités définies."),
      lesson("aq03-l3","Investigation","Méthodes d’analyse","Plan d’investigation, 5 Pourquoi et Ishikawa","Un plan d’investigation définit le problème, la chronologie, le périmètre, les données à collecter, les personnes à entendre et les hypothèses à tester. Les 5 Pourquoi aident à approfondir une chaîne causale, mais une seule branche peut être insuffisante. Ishikawa organise les causes possibles, par exemple Méthodes, Main-d’œuvre, Machines, Matières, Milieu et Mesures. Les hypothèses ne deviennent des causes retenues qu’après vérification par des preuves objectives."),
      lesson("aq03-l4","Investigation","OOS et OOT","Investigations analytiques et tendances","Pour un OOS, examiner d’abord les éléments de laboratoire : calculs, préparation, instrument, méthode, standards, réactifs, exécution, séquence et données sources. Toute répétition doit être justifiée scientifiquement et prévue par une procédure ; il ne faut pas tester jusqu’à obtenir un résultat conforme. Si aucune cause laboratoire n’est démontrée, étendre l’investigation au prélèvement, au procédé et aux lots. Pour un OOT, analyser les séries, la variabilité, les changements et les signaux avant dépassement des spécifications."),
      lesson("aq03-l5","CAPA et clôture","Cause racine et efficacité","Construire une CAPA durable","Distinguer correction immédiate, action corrective et action préventive selon le système de gestion utilisé. La cause racine doit expliquer les faits et être vérifiable. « Erreur humaine » ou « manque d’attention » ne suffit généralement pas sans analyse des conditions de travail, de l’interface, de la procédure et des barrières. Chaque action comporte un responsable, une échéance, un livrable et un critère d’efficacité défini avant clôture. La réalisation d’une formation ou la révision d’une SOP ne prouve pas seule l’efficacité.")
    ],
    quiz: [
      question("Qu’est-ce qui distingue un OOT d’un OOS ?",["L’OOT est toujours hors spécification","L’OOT est une tendance inhabituelle qui peut rester dans les limites","L’OOS ne concerne que la microbiologie"],1),
      question("Une répétition d’analyse après OOS doit être :",["Systématique jusqu’à conformité","Scientifiquement justifiée et encadrée","Décidée uniquement par l’analyste"],1),
      question("Quel est le défaut d’une conclusion « erreur humaine » sans autre analyse ?",["Elle identifie toujours la cause racine","Elle peut masquer des facteurs systémiques et des barrières défaillantes","Elle dispense de collecter les preuves"],1),
      question("Quel élément démontre le mieux l’efficacité d’une CAPA ?",["La formation a été planifiée","La procédure a été révisée","Un critère prédéfini est atteint sur une période et un échantillon justifiés"],2)
    ]
  },
  {
    id: "academoe-aq-04", title: "04 — Management des risques qualité selon ICH Q9(R1)",
    domain: "Management de la qualité", level: "Avancé", duration: "7 h", passingScore: 75,
    objective: "Appliquer les principes ICH Q9(R1) pour identifier, analyser, maîtriser, communiquer et revoir les risques qualité.",
    description: "Approfondissement des méthodes AMDEC/FMEA, HACCP, HAZOP, arbre des défaillances, incertitude, biais et formalité proportionnée.",
    status: "published",
    outcomes: ["Définir un contexte et des critères de risque.", "Sélectionner une méthode adaptée.", "Distinguer risque initial et résiduel.", "Justifier la décision et organiser la revue."],
    prerequisites: "Connaissance des BPF et des processus qualité ; expérience opérationnelle recommandée.",
    references: [
      { title: "ICH Q9(R1) — Quality Risk Management", url: "https://ich.org/guidelines/q9/" },
      { title: "FDA — Quality Risk Management Q9(R1)", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/q9r1-quality-risk-management" },
      { title: "ICH Q10 — Pharmaceutical Quality System", url: "https://ich.org/page/quality-guidelines" },
      { title: "WHO — GMP", url: "https://www.who.int/teams/health-product-policy-and-standards/standards-and-specifications/norms-and-standards/gmp" }
    ],
    caseStudy: { title: "Évaluation du risque de contamination croisée", scenario: "Deux produits partagent certains équipements. Les profils de toxicité, les solubilités, les méthodes de nettoyage et les capacités analytiques diffèrent.", tasks: ["Définir le danger, le dommage et les scénarios d’exposition.", "Identifier les données nécessaires et les incertitudes.", "Choisir une méthode de risque et justifier la formalité.", "Proposer des contrôles et une revue du risque résiduel."], correction: "La correction attendue identifie les dangers et voies de transfert, mobilise les données toxicologiques, analytiques et de nettoyabilité, explicite les incertitudes, puis justifie les mesures de maîtrise et la revue du risque résiduel. Un score seul ne suffit pas." },
    lessons: [
      lesson("aq04-l1","Principes ICH Q9","Fondements","Le risque qualité et la protection du patient","La gestion des risques qualité relie les connaissances scientifiques à la protection du patient. Elle doit être intégrée aux décisions de développement, fabrication, contrôle, distribution et changement. ICH Q9(R1) insiste sur la proportionnalité de l’effort, de la formalité et de la documentation à l’importance du risque et à la complexité de la décision. Une matrice ne remplace pas le jugement scientifique. Les hypothèses, incertitudes et limites doivent rester visibles."),
      lesson("aq04-l2","Processus QRM","Définition du contexte","Définir le problème, le danger et les critères","Commencer par une question précise : quel dommage, pour qui, dans quelles conditions et sur quel périmètre ? Définir produit, procédé, étape, population, durée et hypothèses. Identifier les données disponibles et manquantes. Les critères de gravité, probabilité, détectabilité ou autres dimensions doivent être définis avant le scoring. La méthode et les seuils doivent être compréhensibles par les participants et cohérents avec la décision attendue."),
      lesson("aq04-l3","Méthodes","AMDEC/FMEA et HACCP","Choisir une méthode adaptée","L’AMDEC identifie fonctions, modes de défaillance, effets, causes et contrôles. Les scores de gravité, occurrence et détection doivent avoir des définitions opérationnelles. Un RPN ne doit pas masquer un effet grave. HACCP identifie dangers et étapes de maîtrise, avec limites, surveillance, corrections et vérification. La méthode choisie doit répondre à la question, et non être appliquée par habitude."),
      lesson("aq04-l4","Méthodes","HAZOP et arbres","Analyse de systèmes complexes","HAZOP explore les écarts à l’intention de conception à l’aide de mots-guides. L’arbre des défaillances part d’un événement redouté et décompose les combinaisons causales. Ces outils sont utiles pour les installations, utilités, procédés complexes et systèmes automatisés. Faire participer des experts de terrain, documenter les hypothèses et identifier les données qui permettraient de réduire l’incertitude."),
      lesson("aq04-l5","Maîtrise et revue","Décision et risque résiduel","Réduction, acceptation et communication","Les options comprennent éviter le risque, réduire sa probabilité ou ses conséquences, renforcer la détection ou accepter un risque résiduel selon des critères et une autorité définis. Une acceptation doit être justifiée et ne peut pas écarter une exigence réglementaire. Communiquer le propriétaire du risque, les actions, les hypothèses et les critères de revue. Réévaluer après changement, incident, nouvelle connaissance ou signal de tendance.")
    ],
    quiz: [
      question("Selon ICH Q9(R1), la formalité d’une analyse doit être :",["Identique pour tous les sujets","Proportionnée au risque, à la complexité et à l’incertitude","Toujours maximale"],1),
      question("Quel est un risque d’utilisation isolée du RPN ?",["Il garantit la conformité","Il peut masquer une gravité élevée derrière un score global","Il remplace les preuves"],1),
      question("Quand faut-il revoir une analyse de risque ?",["Uniquement à date fixe","Après un changement, un incident ou une nouvelle connaissance pertinente","Jamais après approbation"],1),
      question("Que doit contenir une acceptation de risque résiduel ?",["Une justification et une autorisation selon les critères définis","Une simple note orale","Aucune trace si le score est bas"],0)
    ]
  },
  {
    id: "academoe-aq-05", title: "05 — Qualification et validation en industrie pharmaceutique",
    domain: "Validation et qualification", level: "Avancé", duration: "14 h", passingScore: 75,
    objective: "Construire une stratégie de qualification et validation fondée sur l’usage prévu, les exigences, les risques et le cycle de vie.",
    description: "Qualification des locaux, équipements et utilités ; validation des procédés, du nettoyage, des méthodes analytiques et des systèmes informatisés.",
    status: "published",
    outcomes: ["Définir une stratégie et des exigences testables.", "Relier URS, DQ, IQ, OQ et PQ.", "Décrire validation procédé et nettoyage.", "Maintenir l’état qualifié et validé."],
    prerequisites: "Notions de procédés pharmaceutiques, équipements et documentation qualité.",
    references: [
      { title: "EU GMP Annex 15 — Qualification and Validation", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" },
      { title: "FDA — Process Validation: General Principles and Practices", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/process-validation-general-principles-and-practices" },
      { title: "ICH Q2(R2) — Validation of Analytical Procedures", url: "https://ich.org/guidelines/q2/" },
      { title: "ICH Q14 — Analytical Procedure Development", url: "https://ich.org/guidelines/q14/" }
    ],
    caseStudy: { title: "Remplacement d’un mélangeur de fabrication", scenario: "Un mélangeur de capacité différente remplace un équipement existant. Le produit et la formule restent identiques, mais la géométrie et les paramètres de fonctionnement changent.", tasks: ["Identifier les exigences utilisateur et attributs qualité concernés.", "Évaluer les impacts sur procédé, nettoyage et données.", "Proposer les activités de qualification et validation justifiées.", "Définir les critères d’acceptation et la surveillance après mise en service."], correction: "La correction attendue relie les exigences utilisateur aux fonctions critiques, attributs qualité et paramètres procédé, puis définit les activités DQ/IQ/OQ/PQ ou essais combinés justifiés, les critères d’acceptation et la surveillance continue." },
    lessons: [
      lesson("aq05-l1","Stratégie","Cycle de vie","Qualification, validation et usage prévu","La qualification démontre qu’une installation, un équipement ou un système est correctement installé et fonctionne selon son usage. La validation démontre qu’un procédé, une méthode ou un système atteint de façon reproductible les résultats attendus. La stratégie commence par l’usage prévu, les exigences, les fonctions critiques et les risques. Elle se poursuit par la conception, les essais, la mise en service, la surveillance, la gestion des changements et le retrait."),
      lesson("aq05-l2","Qualification","URS, DQ, IQ, OQ, PQ","Construire des preuves traçables","L’URS décrit les besoins utilisateur en termes testables : fonctions, plages, alarmes, accès, interfaces et données. DQ vérifie que la conception répond aux exigences. IQ vérifie l’installation. OQ teste le fonctionnement dans les plages prévues. PQ démontre la performance dans les conditions réelles ou représentatives. Les activités peuvent être combinées si la justification est documentée. Une matrice de traçabilité relie chaque exigence aux tests et aux preuves."),
      lesson("aq05-l3","Validation procédé","Approche cycle de vie","Conception, qualification et vérification continue","La validation procédé comprend la conception fondée sur la connaissance, la qualification du procédé et la vérification continue pendant la production de routine. Les attributs critiques qualité et paramètres critiques doivent être reliés à une stratégie de contrôle. Le nombre de lots n’est pas universel : il doit être justifié selon la variabilité, la connaissance et le risque. Les tendances et changements permettent de détecter une perte de maîtrise."),
      lesson("aq05-l4","Validation spécialisée","Nettoyage et méthodes","Nettoyage et validation analytique","La validation du nettoyage considère produits, équipements, surfaces, résidus, prélèvements, récupération et capacité analytique. Le pire cas doit être justifié scientifiquement, notamment par toxicité, solubilité et nettoyabilité. Pour une méthode analytique, les caractéristiques de performance sont choisies selon l’usage prévu : spécificité, exactitude, précision, plage et autres paramètres pertinents. Développement et cycle de vie de la méthode doivent être cohérents."),
      lesson("aq05-l5","Maintien de l’état","Changements et systèmes informatisés","Requalification et maîtrise du cycle de vie","Tout changement doit être évalué avant mise en œuvre : impact sur l’usage, exigences, procédé, données, validation et dossiers réglementaires. Définir tests de régression, essais complémentaires ou requalification. Pour les systèmes informatisés, maîtriser accès, audit trail, sauvegardes, interfaces, incidents, fournisseurs et migration. Une revue périodique doit confirmer que le système reste adapté à son usage.")
    ],
    quiz: [
      question("Que démontre principalement une IQ ?",["La performance du procédé commercial","La conformité de l’installation aux exigences définies","La robustesse analytique"],1),
      question("Pourquoi une URS doit-elle être testable ?",["Pour relier chaque exigence à une preuve objective","Pour réduire le nombre de documents","Pour remplacer les protocoles"],0),
      question("La validation procédé est-elle terminée après les lots initiaux ?",["Oui, toujours","Non, elle comprend une vérification continue du maintien de l’état de maîtrise","Oui, si le rapport est signé"],1),
      question("Comment choisir un pire cas de nettoyage ?",["Par habitude uniquement","Par justification scientifique et évaluation des risques","En choisissant le produit le plus récent"],1)
    ]
  },
  {
    id: "academoe-aq-06", title: "06 — Contrôle Qualité et maîtrise analytique",
    domain: "Contrôle qualité", level: "Avancé", duration: "14 h", passingScore: 75,
    objective: "Garantir la fiabilité des résultats analytiques, de l’échantillonnage à la revue des données et à la décision qualité.",
    description: "Échantillonnage, spécifications, validation et développement des méthodes, aptitude du système, OOS/OOT, microbiologie et stabilité.",
    status: "published",
    outcomes: ["Évaluer la représentativité d’un échantillon.", "Comprendre les caractéristiques de validation analytique.", "Conduire une investigation OOS/OOT.", "Revoir les données analytiques avant décision."],
    prerequisites: "Formation scientifique ou expérience en laboratoire de contrôle recommandée.",
    references: [
      { title: "ICH Q2(R2) — Validation of Analytical Procedures", url: "https://ich.org/guidelines/q2/" },
      { title: "ICH Q14 — Analytical Procedure Development", url: "https://ich.org/guidelines/q14/" },
      { title: "ICH Q6A/Q6B — Specifications", url: "https://ich.org/page/quality-guidelines" },
      { title: "FDA — Investigating OOS Test Results", url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/investigating-out-specification-oos-test-results-pharmaceutical-production" }
    ],
    caseStudy: { title: "Dosage inférieur à la spécification", scenario: "Un dosage initial est inférieur à la limite approuvée. Une nouvelle préparation est proposée, mais aucune cause laboratoire n’est encore démontrée.", tasks: ["Préserver les données et échantillons pertinents.", "Définir les vérifications de phase laboratoire.", "Préciser les conditions d’extension à l’investigation procédé.", "Établir les éléments nécessaires à une conclusion justifiée."], correction: "La correction attendue examine la phase laboratoire : calculs, préparation, instrument, méthode, standards, SST et données brutes. Toute répétition doit être justifiée. Sans cause laboratoire démontrée, étendre l’investigation au prélèvement et au procédé." },
    lessons: [
      lesson("aq06-l1","Organisation du laboratoire","Échantillonnage","Représentativité et traçabilité","La fiabilité analytique commence par un échantillon représentatif. Le plan doit définir quantité, localisation, outils, précautions, conditions de transport et conservation. Prévenir contamination, confusion, dégradation et perte d’identité. Tracer le préleveur, la date, le lieu, le contenant et les conditions. Un résultat précis sur un échantillon non représentatif ne permet pas de conclure correctement sur le lot."),
      lesson("aq06-l2","Méthodes analytiques","Spécifications et validation","ICH Q2(R2) et usage prévu","Les spécifications regroupent les tests, procédures analytiques et critères d’acceptation. Elles doivent être scientifiquement justifiées et maîtrisées en version. ICH Q2(R2) décrit les caractéristiques de performance à évaluer selon l’objectif : spécificité/sélectivité, exactitude, précision, plage et limites lorsque pertinentes. Les critères doivent être définis avant l’étude. La validation doit correspondre à la matrice et à l’usage prévu."),
      lesson("aq06-l3","Méthodes analytiques","Développement et aptitude","ICH Q14, robustesse et SST","ICH Q14 apporte une approche structurée du développement analytique et de la stratégie de contrôle. Les paramètres susceptibles d’influencer la performance doivent être identifiés. Le test d’aptitude du système confirme que le système répond aux critères préétablis avant ou pendant l’analyse selon la méthode. Un SST échoué doit être traité selon procédure. Il ne faut pas poursuivre l’analyse comme si le système était valide."),
      lesson("aq06-l4","Résultats atypiques","OOS et OOT","Investigation et interprétation","Pour un OOS, préserver les données et commencer par une phase laboratoire structurée : calculs, préparation, instrument, méthode, standards, réactifs et exécution. Les répétitions ne doivent pas être utilisées pour obtenir artificiellement un résultat conforme. Si aucune cause laboratoire n’est démontrée, étendre l’investigation au prélèvement et au procédé. Un OOT peut révéler une dérive avant dépassement des limites et justifier une investigation proportionnée."),
      lesson("aq06-l5","Surveillance et décision","Stabilité et revue des données","De la donnée à la décision qualité","Les programmes de stabilité évaluent l’évolution des attributs qualité dans des conditions définies. Les chambres, prélèvements, méthodes et résultats doivent être maîtrisés. La revue analytique vérifie complétude, intégrité, séquences, calculs, critères, données sources et tendances pertinentes. Une conformité ponctuelle ne doit pas masquer une dérive ou une anomalie de données. La décision de lot s’appuie sur l’ensemble des preuves pertinentes.")
    ],
    quiz: [
      question("Qu’est-ce qui conditionne la représentativité d’un résultat ?",["Uniquement la précision de l’instrument","La stratégie d’échantillonnage et la maîtrise de l’échantillon","La mise en page du rapport"],1),
      question("La précision décrit principalement :",["La proximité entre mesures répétées","La proximité de la valeur vraie","La spécificité de la méthode"],0),
      question("Que faire si aucune cause laboratoire d’un OOS n’est démontrée ?",["Écarter le résultat","Répéter jusqu’à conformité","Étendre l’investigation au prélèvement et au procédé selon la procédure"],2),
      question("Pourquoi surveiller les OOT ?",["Pour détecter des dérives avant un OOS","Pour modifier les spécifications","Pour supprimer les résultats atypiques"],0)
    ]
  },
  {
    id: "academoe-aq-07", title: "07 — Audits, inspections et amélioration continue",
    domain: "Audits et conformité", level: "Avancé", duration: "10 à 11 h", passingScore: 75,
    objective: "Planifier des audits fondés sur les risques, formuler des constats objectifs, préparer les inspections et piloter l’amélioration du système qualité.",
    description: "Programme d’audit, techniques d’entretien, preuves, classification des constats, inspection, fournisseurs, réclamations, rappels et revue de direction.",
    status: "published",
    outcomes: ["Construire un programme d’audit fondé sur les risques.", "Collecter et documenter des preuves objectives.", "Rédiger des constats défendables.", "Piloter les réponses CAPA et l’amélioration continue."],
    prerequisites: "Connaissance des BPF et des processus qualité.",
    references: [
      { title: "EU GMP Volume 4 — Chapter 9 Self Inspection", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" },
      { title: "ICH Q10 — Pharmaceutical Quality System", url: "https://ich.org/page/quality-guidelines" },
      { title: "PIC/S — Publications and GMP Guide", url: "https://picscheme.org/en/publications" },
      { title: "EU GDP Guidelines", url: "https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en" }
    ],
    caseStudy: { title: "Audit du processus CAPA", scenario: "Sur douze CAPA échantillonnées, cinq sont en retard, trois ont été réouvertes et quatre ont été clôturées sans preuve claire d’efficacité.", tasks: ["Définir les preuves complémentaires à examiner.", "Rédiger un constat reliant exigence, fait et risque.", "Analyser les causes systémiques possibles.", "Proposer une CAPA avec indicateurs et critères d’efficacité."], correction: "La correction attendue examine dossiers CAPA, causes, retards, extensions, preuves de réalisation et critères d’efficacité. Le constat relie exigence, fait et risque. Les actions système renforcent priorisation, gouvernance, ressources et vérification d’efficacité." },
    lessons: [
      lesson("aq07-l1","Programme d’audit","Planification","Audit interne, fournisseur et inspection","Un audit évalue des activités et résultats par rapport à des critères définis. Le programme doit couvrir les processus, systèmes, sites et fournisseurs selon leur criticité, leur historique, les changements et les tendances. L’audit interne doit être suffisamment indépendant et conduit par des personnes compétentes. Une inspection réglementaire relève de l’autorité compétente et de son mandat ; elle ne doit pas être confondue avec un audit interne."),
      lesson("aq07-l2","Conduite de l’audit","Entretiens et preuves","Observer le travail réel et trianguler les informations","Préparer objectif, périmètre, critères, équipe, plan et échantillonnage. Pendant l’audit, observer le processus réel, poser des questions ouvertes et comparer les entretiens aux enregistrements et procédures. Une preuve doit être pertinente, vérifiable et reliée au périmètre. Documenter les références, dates et limites de l’échantillon. Éviter les conclusions fondées sur une impression ou une seule déclaration non corroborée."),
      lesson("aq07-l3","Constats et rapport","Rédaction et classification","Exigence, fait, écart et risque","Un constat solide relie une exigence identifiable à un fait observé et à une preuve vérifiable. Décrire l’écart sans jugement personnel. La classification suit le référentiel applicable et les règles de l’organisation ou de l’autorité ; les catégories ne sont pas automatiquement transposables d’un cadre à l’autre. Le rapport précise objectif, critères, dates, périmètre, synthèse, constats et conclusion."),
      lesson("aq07-l4","Inspection et fournisseurs","Réponses et maîtrise externe","Préparation d’inspection et audits fournisseurs","Maintenir une préparation continue : interlocuteurs, accès documentaire, traçabilité des demandes et réponses. Répondre précisément, sans spéculer ni dissimuler. Pour les fournisseurs, évaluer criticité, système qualité, traçabilité, changements, sous-traitance, déviations et CAPA. Les contrats qualité clarifient responsabilités, notification, accès aux données et droit d’audit. La sous-traitance ne supprime pas les responsabilités du donneur d’ordre."),
      lesson("aq07-l5","Amélioration continue","Revue et performance","Réclamations, rappels et management review","Les réclamations et défauts qualité doivent être enregistrés, évalués et investigués. Selon le risque, une escalade, une notification ou un rappel peut être nécessaire selon les exigences applicables. Les indicateurs de CAPA, audits, réclamations, rejets et fournisseurs alimentent la revue de direction. Le cycle PDCA aide à transformer les enseignements en amélioration durable. Mesurer les résultats et la réduction des récurrences, pas seulement le nombre d’actions clôturées.")
    ],
    quiz: [
      question("Sur quoi repose un constat d’audit défendable ?",["Une impression générale","Une exigence et une preuve objective","Une rumeur répétée"],1),
      question("Comment prioriser le programme d’audit ?",["Selon le risque, l’historique et les changements","Selon l’ordre alphabétique","Selon la disponibilité uniquement"],0),
      question("Une inspection réglementaire est :",["Identique à un audit interne","Une activité conduite par l’autorité selon son mandat","Une auto-évaluation"],1),
      question("Quel indicateur renseigne sur la durabilité d’une CAPA ?",["Nombre d’emails envoyés","Taux de récurrence ou critère d’efficacité défini","Nombre de pages du rapport"],1)
    ]
  }
]);
