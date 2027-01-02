// Catalogue public unique des applications QUALEXA présentes dans le dépôt.
// Les identifiants, états et périmètres sont alignés sur le registre CORE et la documentation.
export const QUALEXA_MODULES = Object.freeze([
  { id:"elogbook", nom:"Q-LOGBOOK", description:"Registres électroniques, traçabilité des équipements et suivi des opérations.", icone:"book", statut:"legacy-active", overview:"Registres et opérations pharmaceutiques ; runtime historique actif." },
  { id:"devi", nom:"Q-DEVI", description:"Déviations, investigations, analyse des causes et suivi des actions.", icone:"clipboard", statut:"active", overview:"Prototype métier local accessible ; persistance et autorisations serveur à raccorder." },
  { id:"capa", nom:"Q-CAPA", description:"Actions correctives et préventives, échéances et vérification d’efficacité.", icone:"target", statut:"planned", overview:"Structure de module préparée ; fonctions métier à développer et raccorder." },
  { id:"riski", nom:"Q-RISKI", description:"Évaluation des risques qualité, AMDEC et suivi des mesures de maîtrise.", icone:"shield", statut:"planned", overview:"Fonctions AMDEC disponibles en développement local ; persistance locale navigateur." },
  { id:"qa-academy", nom:"Q-ACADEMIE", description:"Parcours pédagogiques, leçons, quiz et développement des compétences.", icone:"graduation", statut:"active", overview:"Catalogue pédagogique, leçons, quiz et exercices en local." },
  { id:"clean", nom:"Q-CLEAN", description:"Préparation et pilotage des activités de validation du nettoyage.", icone:"flask", statut:"planned", overview:"Structure de module préparée ; le runtime historique reste la référence." },
  { id:"inspect", nom:"Q-INSPECT", description:"Check-lists, audits, inspections et suivi des constats.", icone:"search", statut:"active", overview:"Prototype initial intégré au portail ; stockage local de développement." },
  { id:"network", nom:"Q-NETWORK", description:"Réseau professionnel, profils et collaboration dans l’industrie pharmaceutique.", icone:"network", statut:"development", overview:"Application et contrats de service documentés ; données et intégration à qualifier." }
]);
