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
      z: (random() - 0.5) * 1500,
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

/** Affiche le graphe de démonstration dans une scène spatiale 3D avec orbite, profondeur, zoom et inspection. */
export function renderRelationSpaceDemo(container, graph = createRelationSpaceDemoGraph()) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("NETWORK_RELATION_SPACE_CONTAINER_REQUIRED");
  const wrapper = document.createElement("div");
  wrapper.className = "qxn-demo-visualizer qxn-demo-universe";
  const canvas = document.createElement("canvas");
  canvas.className = "qxn-demo-canvas";
  canvas.setAttribute("role", "application");
  canvas.setAttribute("tabindex", "0");
  canvas.setAttribute("aria-label", "Univers tridimensionnel de mille profils fictifs. Faites glisser pour orbiter, utilisez la molette ou les touches plus et moins pour zoomer. Flèches pour orienter, espace pour suspendre la rotation, origine pour recentrer.");
  const controls = document.createElement("div");
  controls.className = "qxn-demo-controls";
  const zoomOut = document.createElement("button");
  zoomOut.type = "button"; zoomOut.textContent = "−"; zoomOut.setAttribute("aria-label", "Dézoomer");
  const zoomLabel = document.createElement("span"); zoomLabel.textContent = "100 %";
  const zoomIn = document.createElement("button");
  zoomIn.type = "button"; zoomIn.textContent = "+"; zoomIn.setAttribute("aria-label", "Zoomer");
  const pause = document.createElement("button");
  pause.type = "button"; pause.textContent = "Pause rotation"; pause.setAttribute("aria-pressed", "false");
  const reset = document.createElement("button");
  reset.type = "button"; reset.textContent = "Recentrer";
  controls.append(zoomOut, zoomLabel, zoomIn, pause, reset);
  const telemetry = document.createElement("div");
  telemetry.className = "qxn-demo-telemetry";
  const profileMetric = document.createElement("span");
  profileMetric.textContent = graph.nodes.length.toLocaleString("fr-FR") + " PROFILS";
  const linkMetric = document.createElement("span");
  linkMetric.textContent = graph.links.length.toLocaleString("fr-FR") + " CONNEXIONS";
  telemetry.append(profileMetric, linkMetric);
  const tooltip = document.createElement("output");
  tooltip.className = "qxn-demo-tooltip";
  tooltip.textContent = "Univers Q-NETWORK · faites glisser pour explorer les constellations.";
  wrapper.append(controls, telemetry, canvas, tooltip);
  container.replaceChildren(wrapper);

  const context = canvas.getContext("2d");
  if (!context) {
    tooltip.textContent = "Canvas indisponible dans ce navigateur.";
    return { nodeCount: graph.nodes.length, linkCount: graph.links.length, destroy() {} };
  }
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const camera = { yaw: -0.28, pitch: 0.18, zoom: 1, dragging: false, lastX: 0, lastY: 0 };
  let width = 1, height = 1, pixelRatio = 1, frame = 0, animationId = 0;
  let rotating = !reducedMotion;
  let projected = [];
  let selectedIndex = -1;

  /** Redimensionne la scène 3D selon le conteneur et la densité de pixels de l'écran. */
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio); canvas.height = Math.round(height * pixelRatio);
    draw();
  };

  /** Projette un point du volume 3D sur le plan écran selon l'orientation et la perspective caméra. */
  const project = node => {
    const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const x1 = node.x * cy - node.z * sy;
    const z1 = node.x * sy + node.z * cy;
    const y1 = node.y * cp - z1 * sp;
    const z2 = node.y * sp + z1 * cp;
    const focal = Math.min(width, height) * 0.78 * camera.zoom;
    const depth = 1500 / (1500 + z2);
    return { x: width / 2 + x1 * focal / 900 * depth, y: height / 2 + y1 * focal / 900 * depth, depth, z: z2 };
  };

  /** Dessine le champ d'étoiles, les connexions et les profils avec profondeur et perspective. */
  const draw = () => {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const background = context.createRadialGradient(width * .5, height * .48, 8, width * .5, height * .5, Math.max(width, height) * .72);
    background.addColorStop(0, "#102f50"); background.addColorStop(.55, "#07182e"); background.addColorStop(1, "#020713");
    context.fillStyle = background; context.fillRect(0, 0, width, height);
    // Les étoiles de fond sont fixes dans l'écran pour renforcer la sensation de profondeur.
    for (let i = 0; i < 105; i += 1) {
      const x = ((i * 127.1) % 997) / 997 * width;
      const y = ((i * 311.7) % 991) / 991 * height;
      const alpha = .18 + ((i * 19) % 60) / 100;
      context.fillStyle = "rgba(190,225,255," + alpha + ")";
      context.fillRect(x, y, i % 9 === 0 ? 1.8 : 1, i % 9 === 0 ? 1.8 : 1);
    }
    projected = graph.nodes.map(node => project(node));
    context.lineWidth = .7;
    graph.links.forEach(link => {
      const a = projected[link.source], b = projected[link.target];
      if (!a || !b || a.depth < .18 || b.depth < .18) return;
      const connectedToSelection = selectedIndex >= 0 && (link.source === selectedIndex || link.target === selectedIndex);
      const alpha = connectedToSelection ? .9 : Math.max(.025, Math.min(.24, (a.depth + b.depth) * .1));
      context.strokeStyle = connectedToSelection ? "rgba(105,245,255," + alpha + ")" : "rgba(72,195,229," + alpha + ")";
      context.lineWidth = connectedToSelection ? 1.7 : .65;
      context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke();
    });
    const order = graph.nodes.map((node, index) => ({ node, point: projected[index], index })).sort((a, b) => a.point.z - b.point.z);
    order.forEach(({ node, point, index }) => {
      if (point.depth < .12) return;
      const radius = Math.max(.8, node.radius * point.depth * camera.zoom);
      const isSelected = index === selectedIndex;
      context.beginPath(); context.arc(point.x, point.y, isSelected ? radius + 3 : radius, 0, Math.PI * 2);
      context.fillStyle = isSelected ? "#ffffff" : point.depth > 1 ? "#d8fbff" : "#55cce9";
      context.shadowColor = isSelected ? "#a6fbff" : "#38bfe9"; context.shadowBlur = isSelected ? 25 : Math.max(1, 9 * point.depth);
      context.fill(); context.shadowBlur = 0;
      if (isSelected) {
        context.beginPath(); context.arc(point.x, point.y, radius + 9, 0, Math.PI * 2);
        context.strokeStyle = "rgba(140,248,255,.9)"; context.lineWidth = 1.4; context.stroke();
      }
    });
    const centerPulse = 13 + Math.sin(frame * .045) * 1.5;
    context.beginPath(); context.arc(width / 2, height / 2, centerPulse, 0, Math.PI * 2);
    context.fillStyle = "#e8fdff"; context.shadowColor = "#5beaff"; context.shadowBlur = 24; context.fill(); context.shadowBlur = 0;
    context.beginPath(); context.arc(width / 2, height / 2, 23, 0, Math.PI * 2);
    context.strokeStyle = "rgba(91,234,255,.7)"; context.lineWidth = 1; context.stroke();
    zoomLabel.textContent = Math.round(camera.zoom * 100) + " %";
  };

  /** Met à jour l'orbite et cadence le rendu sans animation lorsque le mouvement réduit est demandé. */
  const animate = () => {
    if (rotating && !camera.dragging) camera.yaw += .0017;
    frame += 1; draw();
    if (!reducedMotion) animationId = window.requestAnimationFrame(animate);
  };

  /** Change l'échelle de la caméra en conservant le centre de l'univers. */
  const changeZoom = factor => { camera.zoom = Math.max(.35, Math.min(2.8, camera.zoom * factor)); draw(); };

  /** Recherche l'indice du nœud le plus proche du pointeur dans la projection 3D courante. */
  const findNearestNode = event => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    let nearestIndex = -1, distance = 15;
    projected.forEach((point, index) => {
      const candidate = Math.hypot(point.x - x, point.y - y);
      if (candidate < distance) { nearestIndex = index; distance = candidate; }
    });
    return nearestIndex;
  };

  /** Affiche le profil sélectionné et met en évidence ses connexions dans la constellation. */
  const selectNode = event => {
    const index = findNearestNode(event);
    if (index < 0) {
      selectedIndex = -1;
      tooltip.textContent = "Aucune étoile sélectionnée · choisissez un nœud lumineux.";
    } else {
      selectedIndex = index;
      const selectedNode = graph.nodes[index];
      const degree = graph.links.filter(link => link.source === index || link.target === index).length;
      tooltip.textContent = selectedNode.name + " · " + degree + " connexions · profil fictif de démonstration";
    }
    draw();
  };

  /** Identifie le profil le plus proche du pointeur et actualise l'indication contextuelle. */
  const inspect = event => {
    if (selectedIndex >= 0) return;
    const index = findNearestNode(event);
    tooltip.textContent = index >= 0 ? graph.nodes[index].name + " · cliquer pour isoler ses connexions" : "Univers Q-NETWORK · faites glisser pour explorer les constellations.";
  };

  /** Démarre l'orbite manuelle de la caméra à partir du pointeur. */
  const pointerDown = event => {
    camera.dragging = true; camera.lastX = event.clientX; camera.lastY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
  };

  /** Oriente la caméra pendant le glissement ou inspecte le profil sous le pointeur. */
  const pointerMove = event => {
    if (camera.dragging) {
      camera.yaw += (event.clientX - camera.lastX) * .006;
      camera.pitch = Math.max(-1.35, Math.min(1.35, camera.pitch + (event.clientY - camera.lastY) * .006));
      camera.lastX = event.clientX; camera.lastY = event.clientY; draw();
    } else inspect(event);
  };

  /** Termine l'orbite manuelle après le relâchement du pointeur. */
  const pointerUp = () => { camera.dragging = false; };

  /** Ajuste le zoom à la molette sans déclencher le défilement de la page. */
  const wheel = event => { event.preventDefault(); changeZoom(event.deltaY < 0 ? 1.1 : .91); };

  /** Active ou suspend la rotation automatique de l'univers. */
  const toggleRotation = () => {
    rotating = !rotating; pause.textContent = rotating ? "Pause rotation" : "Reprendre rotation";
    pause.setAttribute("aria-pressed", String(!rotating));
    if (reducedMotion) draw();
  };

  /** Restaure l'orientation, l'inclinaison et le zoom initiaux de la caméra. */
  const recenter = () => { camera.yaw = -.28; camera.pitch = .18; camera.zoom = 1; draw(); };

  /** Interprète les commandes clavier pour explorer l’univers sans souris ni geste tactile. */
  const keyboardControl = event => {
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", " ", "Home"].includes(key)) return;
    event.preventDefault();
    if (key === "ArrowLeft") camera.yaw -= .12;
    if (key === "ArrowRight") camera.yaw += .12;
    if (key === "ArrowUp") camera.pitch = Math.max(-1.35, camera.pitch - .1);
    if (key === "ArrowDown") camera.pitch = Math.min(1.35, camera.pitch + .1);
    if (key === "+" || key === "=") camera.zoom = Math.min(2.8, camera.zoom * 1.15);
    if (key === "-" || key === "_") camera.zoom = Math.max(.35, camera.zoom * .87);
    if (key === " ") toggleRotation();
    if (key === "Home") recenter();
    draw();
  };

  zoomIn.addEventListener("click", () => changeZoom(1.2));
  zoomOut.addEventListener("click", () => changeZoom(.83));
  pause.addEventListener("click", toggleRotation);
  reset.addEventListener("click", recenter);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("click", selectNode);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("keydown", keyboardControl);
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  resize();
  if (!reducedMotion) animationId = window.requestAnimationFrame(animate);
  return {
    nodeCount: graph.nodes.length,
    linkCount: graph.links.length,
    /** Libère la boucle d'animation, les observateurs et les événements de la scène 3D. */
    destroy() {
      window.cancelAnimationFrame(animationId);
      observer?.disconnect();
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("click", selectNode);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("keydown", keyboardControl);
    }
  };
}
