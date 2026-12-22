/**
 * QUALEXA Q-NETWORK — moteur métier et rendu 2D de l'espace personnel de relations.
 * Les entrées sont exclusivement fournies par le service persistant injecté.
 */

/** Valide et normalise une liste de profils sans créer de données de démonstration. */
export function normalizeRelationSpaceProfiles(profiles, ownerProfileId) {
  if (!Array.isArray(profiles)) throw new Error("NETWORK_RELATION_SPACE_INVALID_RESPONSE");
  const ownerId = String(ownerProfileId ?? "").trim();
  if (!ownerId) throw new Error("NETWORK_RELATION_SPACE_OWNER_REQUIRED");
  if (profiles.length > 10) throw new Error("NETWORK_RELATION_SPACE_LIMIT_REACHED");
  const seen = new Set();
  return profiles.map(profile => {
    const id = String(profile?.id ?? profile?.profileId ?? "").trim();
    if (!id || id === ownerId) throw new Error("NETWORK_RELATION_SPACE_PROFILE_INVALID");
    if (seen.has(id)) throw new Error("NETWORK_RELATION_SPACE_DUPLICATE");
    seen.add(id);
    return {
      id,
      name: String(profile.name ?? profile.fullName ?? [profile.firstName, profile.lastName].filter(Boolean).join(" ") ?? "").trim(),
      role: String(profile.role ?? profile.title ?? profile.specialty ?? "").trim(),
      organization: String(profile.organizationName ?? profile.organization?.name ?? "").trim()
    };
  });
}

/** Construit une disposition radiale déterministe pour le profil central et dix profils maximum. */
export function buildRelationSpaceLayout(profiles, center = { x: 500, y: 350 }) {
  const list = Array.isArray(profiles) ? profiles.slice(0, 10) : [];
  const radiusX = 310;
  const radiusY = 220;
  return list.map((profile, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(list.length, 1);
    return {
      ...profile,
      x: Math.round(center.x + Math.cos(angle) * radiusX),
      y: Math.round(center.y + Math.sin(angle) * radiusY)
    };
  });
}

/** Crée l'adaptateur strict du service persistant, sans stockage local ni identité propriétaire fournie par le navigateur. */
export function createNetworkRelationSpaceAdapter(service) {
  const invoke = (method, payload) => {
    if (typeof service?.[method] !== "function") {
      throw new Error(`NETWORK_SERVICE_UNAVAILABLE:relationSpace.${method}`);
    }
    return service[method](payload);
  };
  return Object.freeze({
    async list() {
      const response = await invoke("list", {});
      return normalizeRelationSpaceProfiles(response?.items, response?.ownerProfileId);
    },
    async add(profileId) {
      const id = String(profileId ?? "").trim();
      if (!id) throw new Error("NETWORK_RELATION_SPACE_PROFILE_ID_REQUIRED");
      return invoke("add", { profileId: id });
    },
    async remove(profileId) {
      const id = String(profileId ?? "").trim();
      if (!id) throw new Error("NETWORK_RELATION_SPACE_PROFILE_ID_REQUIRED");
      return invoke("remove", { profileId: id });
    }
  });
}

/** Construit la carte neuronale SVG avec des libellés accessibles et des identifiants échappés. */
export function renderRelationSpaceMap(container, profiles, owner, onSelect = () => {}) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("NETWORK_RELATION_SPACE_CONTAINER_REQUIRED");
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 1000 700");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Cartographie 2D de votre espace personnel de relations professionnelles");
  svg.classList.add("qxn-relation-map");
  const defs = document.createElementNS(ns, "defs");
  const filter = document.createElementNS(ns, "filter");
  filter.setAttribute("id", "qxn-relation-glow");
  const blur = document.createElementNS(ns, "feGaussianBlur");
  blur.setAttribute("stdDeviation", "4");
  blur.setAttribute("result", "blur");
  filter.append(blur);
  defs.append(filter);
  svg.append(defs);

  const center = { x: 500, y: 350 };
  for (const point of buildRelationSpaceLayout(profiles)) {
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", center.x); line.setAttribute("y1", center.y);
    line.setAttribute("x2", point.x); line.setAttribute("y2", point.y);
    line.setAttribute("class", "qxn-relation-link");
    svg.append(line);
    const group = document.createElementNS(ns, "g");
    group.setAttribute("class", "qxn-relation-node");
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", `Ouvrir le profil ${point.name || point.id}`);
    group.dataset.profileId = point.id;
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", point.x); circle.setAttribute("cy", point.y); circle.setAttribute("r", "25");
    group.append(circle);
    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", point.x); label.setAttribute("y", point.y + 43);
    label.setAttribute("text-anchor", "middle");
    label.textContent = (point.name || point.id).slice(0, 25);
    group.append(label);
    group.addEventListener("click", () => onSelect(point.id));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(point.id); }
    });
    svg.append(group);
  }
  const core = document.createElementNS(ns, "g");
  core.setAttribute("class", "qxn-relation-core");
  const coreCircle = document.createElementNS(ns, "circle");
  coreCircle.setAttribute("cx", center.x); coreCircle.setAttribute("cy", center.y); coreCircle.setAttribute("r", "42");
  core.append(coreCircle);
  const coreLabel = document.createElementNS(ns, "text");
  coreLabel.setAttribute("x", center.x); coreLabel.setAttribute("y", center.y + 4);
  coreLabel.setAttribute("text-anchor", "middle");
  coreLabel.textContent = String(owner?.name || "MON PROFIL").slice(0, 22);
  core.append(coreLabel);
  svg.append(core);
  container.replaceChildren(svg);
  return svg;
}
