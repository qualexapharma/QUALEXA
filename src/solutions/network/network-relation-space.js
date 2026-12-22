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


/** Génère un graphe de démonstration reproductible de 1 000 profils et de liens aléatoires, sans donnée métier ni persistance. */
export function createRelationSpaceDemoGraph(count = 1000, seed = 20261222) {
  const total = Math.max(1, Math.min(1000, Math.floor(Number(count) || 1000)));
  let state = seed >>> 0;
  // Produit une séquence pseudo-aléatoire stable pour que la simulation soit reproductible.
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const nodes = Array.from({ length: total }, (_, index) => {
    const angle = random() * Math.PI * 2;
    const distance = 70 + Math.sqrt(random()) * 850;
    return {
      id: "demo-profile-" + String(index + 1).padStart(4, "0"),
      name: "Profil test " + String(index + 1).padStart(4, "0"),
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      radius: 2.2 + random() * 1.8
    };
  });
  const links = [];
  const seen = new Set();
  nodes.forEach((node, index) => {
    const degree = 1 + Math.floor(random() * 3);
    for (let edge = 0; edge < degree; edge += 1) {
      if (total < 2) break;
      let targetIndex = Math.floor(random() * total);
      if (targetIndex === index) targetIndex = (targetIndex + 1) % total;
      const a = Math.min(index, targetIndex);
      const b = Math.max(index, targetIndex);
      const key = a + ":" + b;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ source: a, target: b });
    }
  });
  return { nodes, links, owner: { id: "demo-owner", name: "MON PROFIL" }, isDemo: true };
}

/** Affiche le graphe de démonstration sur canvas avec zoom, déplacement et inspection des nœuds. */
export function renderRelationSpaceDemo(container, graph = createRelationSpaceDemoGraph()) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("NETWORK_RELATION_SPACE_CONTAINER_REQUIRED");
  const wrapper = document.createElement("div");
  wrapper.className = "qxn-demo-visualizer";
  const canvas = document.createElement("canvas");
  canvas.className = "qxn-demo-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Simulation visuelle de mille profils de test et de leurs relations aléatoires. Utilisez la molette pour zoomer et faites glisser pour déplacer.");
  const tooltip = document.createElement("output");
  tooltip.className = "qxn-demo-tooltip";
  tooltip.textContent = "Survolez un point pour inspecter un profil de test.";
  const controls = document.createElement("div");
  controls.className = "qxn-demo-controls";
  const zoomOut = document.createElement("button");
  zoomOut.type = "button"; zoomOut.textContent = "−"; zoomOut.setAttribute("aria-label", "Dézoomer");
  const zoomLabel = document.createElement("span"); zoomLabel.textContent = "100 %";
  const zoomIn = document.createElement("button");
  zoomIn.type = "button"; zoomIn.textContent = "+"; zoomIn.setAttribute("aria-label", "Zoomer");
  const reset = document.createElement("button");
  reset.type = "button"; reset.textContent = "Recentrer";
  controls.append(zoomOut, zoomLabel, zoomIn, reset);
  wrapper.append(controls, canvas, tooltip);
  container.replaceChildren(wrapper);

  const context = canvas.getContext("2d");
  if (!context) {
    tooltip.textContent = "Canvas indisponible dans ce navigateur.";
    return { nodeCount: graph.nodes.length, linkCount: graph.links.length, destroy() {} };
  }
  const view = { scale: 0.48, x: 0, y: 0, dragging: false, pointerX: 0, pointerY: 0 };
  let width = 0;
  let height = 0;
  let pixelRatio = 1;


  /** Redimensionne le canevas en tenant compte de la densité de pixels de l'écran. */
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    draw();
  };

  /** Dessine les arêtes et les mille nœuds à partir de la transformation caméra courante. */
  const draw = () => {
    if (!context || !width || !height) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width / 2 + view.x, height / 2 + view.y);
    context.scale(view.scale, view.scale);
    context.lineWidth = 1 / view.scale;
    context.strokeStyle = "rgba(62, 202, 221, .22)";
    context.beginPath();
    graph.links.forEach(link => {
      const source = graph.nodes[link.source];
      const target = graph.nodes[link.target];
      if (!source || !target) return;
      context.moveTo(source.x, source.y);
      context.lineTo(target.x, target.y);
    });
    context.stroke();
    graph.nodes.forEach(node => {
      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      context.fillStyle = "#42c9dc";
      context.shadowColor = "rgba(59, 209, 230, .75)";
      context.shadowBlur = 7 / view.scale;
      context.fill();
    });
    context.shadowBlur = 0;
    context.beginPath();
    context.arc(0, 0, 12, 0, Math.PI * 2);
    context.fillStyle = "#e7ffff";
    context.fill();
    context.strokeStyle = "#36c8dc";
    context.lineWidth = 3 / view.scale;
    context.stroke();
    context.restore();
    zoomLabel.textContent = Math.round(view.scale * 100) + " %";
  };

  /** Modifie le zoom autour du centre de la vue sans déplacer le graphe. */
  const changeZoom = factor => {
    view.scale = Math.max(0.12, Math.min(3.5, view.scale * factor));
    draw();
  };

  /** Convertit les coordonnées écran en coordonnées du graphe pour repérer le nœud survolé. */
  const inspect = event => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left - width / 2 - view.x) / view.scale;
    const y = (event.clientY - rect.top - height / 2 - view.y) / view.scale;
    let nearest = null;
    let distance = 14 / view.scale;
    graph.nodes.forEach(node => {
      const candidate = Math.hypot(node.x - x, node.y - y);
      if (candidate < distance) { nearest = node; distance = candidate; }
    });
    tooltip.textContent = nearest ? nearest.name + " · identifiant de démonstration" : "Survolez un point pour inspecter un profil de test.";
  };

  /** Démarre le déplacement du plan lorsque l'utilisateur saisit la zone de visualisation. */
  const pointerDown = event => {
    view.dragging = true;
    view.pointerX = event.clientX;
    view.pointerY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
  };

  /** Déplace la caméra pendant le glissement ou inspecte le nœud sous le pointeur. */
  const pointerMove = event => {
    if (view.dragging) {
      view.x += event.clientX - view.pointerX;
      view.y += event.clientY - view.pointerY;
      view.pointerX = event.clientX;
      view.pointerY = event.clientY;
      draw();
    } else inspect(event);
  };

  /** Termine le déplacement du plan après le relâchement du pointeur. */
  const pointerUp = () => { view.dragging = false; };

  /** Ajuste le zoom avec la molette sans déclencher le défilement de la page. */
  const wheel = event => { event.preventDefault(); changeZoom(event.deltaY < 0 ? 1.12 : 0.89); };

  zoomIn.addEventListener("click", () => changeZoom(1.25));
  zoomOut.addEventListener("click", () => changeZoom(0.8));
  reset.addEventListener("click", () => { view.scale = 0.48; view.x = 0; view.y = 0; draw(); });
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("wheel", wheel, { passive: false });
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  resize();
  return {
    nodeCount: graph.nodes.length,
    linkCount: graph.links.length,
    /** Libère les observateurs et événements du rendu de démonstration. */
    destroy() {
      observer?.disconnect();
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("wheel", wheel);
    }
  };
}
