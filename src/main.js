/**
 * Point d'entrée de la future application QUALEXA modulaire.
 * Il n'est volontairement pas référencé par index.html tant que la migration
 * E-Logbook n'a pas passé les gates de vérification et de validation.
 */
export { SOLUTIONS, getSolutionById, getAvailableSolutions } from "./portal/applications/solution-registry.js";
export { renderSolutionCatalogue } from "./portal/applications/portal-bootstrap.js";
