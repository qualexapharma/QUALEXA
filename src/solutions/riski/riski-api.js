const ROOT = "/api/riski";
// Exécute une requête HTTP Q-RISKI avec session, protection CSRF et gestion des erreurs API.
async function request(path, options = {}) {
  const headers = { accept: "application/json", ...(options.body ? {"content-type":"application/json"} : {}) };
  if (options.method && options.method !== "GET") {
    const csrf = window.QUALEXA_CSRF_TOKEN?.() || document.querySelector('meta[name="csrf-token"]')?.content;
    if (csrf) headers["x-csrf-token"] = csrf;
  }
  const response = await fetch(ROOT + path, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw Object.assign(new Error(data.message || data.error || "QRI_API_ERROR"), { status: response.status, code: data.error });
  return data.data;
}
// Expose les opérations HTTP de lecture et de modification des analyses et de leurs risques.
export const createRiskiApi = () => Object.freeze({
  list: filters => request("/analyses?" + new URLSearchParams(filters || {})),
  get: id => request("/analyses/" + encodeURIComponent(id)),
  history: (id, { limit = 50, before = null } = {}) => request("/analyses/" + encodeURIComponent(id) + "/history?" + new URLSearchParams({ limit: String(limit), ...(before ? { before: String(before) } : {}) })),
  listReviews: id => request("/analyses/" + encodeURIComponent(id) + "/reviews"),
  createReview: (id, review) => request("/analyses/" + encodeURIComponent(id) + "/reviews", { method:"POST", body:JSON.stringify(review) }),
  create: analysis => request("/analyses", { method:"POST", body:JSON.stringify(analysis) }),
  update: (id, analysis) => request("/analyses/" + encodeURIComponent(id), { method:"PUT", body:JSON.stringify(analysis) }),
  remove: (id, reason) => request("/analyses/" + encodeURIComponent(id), { method:"DELETE", body:JSON.stringify({reason}) }),
  addRisk: (analysisId, risk) => request("/analyses/" + encodeURIComponent(analysisId) + "/risks", { method:"POST", body:JSON.stringify(risk) }),
  updateRisk: (analysisId, riskId, risk) => request("/analyses/" + encodeURIComponent(analysisId) + "/risks/" + encodeURIComponent(riskId), { method:"PUT", body:JSON.stringify(risk) }),
  addAction: (analysisId, riskId, action) => request("/analyses/" + encodeURIComponent(analysisId) + "/risks/" + encodeURIComponent(riskId) + "/actions", { method:"POST", body:JSON.stringify(action) }),
  updateAction: (analysisId, riskId, actionId, action) => request("/analyses/" + encodeURIComponent(analysisId) + "/risks/" + encodeURIComponent(riskId) + "/actions/" + encodeURIComponent(actionId), { method:"PUT", body:JSON.stringify(action) }),
  assessResidual: (analysisId, riskId, assessment) => request("/analyses/" + encodeURIComponent(analysisId) + "/risks/" + encodeURIComponent(riskId) + "/residual", { method:"POST", body:JSON.stringify(assessment) }),
  transition: (id, transition) => request("/analyses/" + encodeURIComponent(id) + "/status", { method:"PATCH", body:JSON.stringify(transition) })
});
