/**
 * Catalogue central des six solutions QUALEXA.
 * Le catalogue décrit la disponibilité fonctionnelle sans activer de faux modules.
 */
export const SOLUTIONS = Object.freeze([
  { id: "elogbook", name: "QUALEXA E-LOGBOOK", code: "EL", description: "Registres électroniques, traçabilité des événements sur les équipements et suivi des opérations.", status: "legacy-active", route: "elogbook" },
  { id: "devi", name: "QUALEXA DEVI", code: "DV", description: "Déviations, investigations et analyses des causes.", status: "planned", route: "devi" },
  { id: "capa", name: "QUALEXA CAPA", code: "CP", description: "Actions correctives, préventives et efficacité.", status: "planned", route: "capa" },
  { id: "riski", name: "QUALEXA RISKI", code: "RK", description: "Gestion des risques qualité.", status: "planned", route: "riski" },
  { id: "qa-academy", name: "QUALEXA QA ACADEMY", code: "QA", description: "Formation et développement des compétences qualité.", status: "planned", route: "qa-academy" },
  { id: "clean", name: "QUALEXA CLEAN", code: "CL", description: "Gestion et calculs de validation du nettoyage.", status: "planned", route: "clean" }
]);

export function getSolutionById(id) {
  return SOLUTIONS.find(solution => solution.id === id) ?? null;
}

export function getAvailableSolutions() {
  return SOLUTIONS.filter(solution => solution.status === "active" || solution.status === "legacy-active");
}
