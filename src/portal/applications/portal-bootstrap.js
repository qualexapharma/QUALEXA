import { SOLUTIONS } from "./solution-registry.js";

/**
 * Initialise un catalogue portail dans un conteneur fourni.
 * Aucun module métier n'est lancé depuis ce catalogue.
 */
export function renderSolutionCatalogue(container, { onSelect = () => {} } = {}) {
  if (!container || typeof container.replaceChildren !== "function") {
    throw new TypeError("Un conteneur DOM valide est requis.");
  }
  const fragment = document.createDocumentFragment();
  for (const solution of SOLUTIONS) {
    const card = document.createElement("article");
    card.className = "qx-solution-card";
    const title = document.createElement("h2");
    title.textContent = solution.name;
    const description = document.createElement("p");
    description.textContent = solution.description;
    const status = document.createElement("span");
    status.className = "qx-solution-status";
    status.textContent = solution.status === "legacy-active" ? "Version historique disponible" : solution.status === "active" ? "Prototype accessible" : "En préparation";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Ouvrir";
    button.disabled = solution.status !== "active" && solution.status !== "legacy-active";
    button.addEventListener("click", () => onSelect(solution));
    card.append(title, description, status, button);
    fragment.append(card);
  }
  container.replaceChildren(fragment);
}
