const ROOT = "/api/riski";
  // function: explique le rôle de cette fonction et les données qu'elle traite.
async function request(path, options = {}) {
  const headers = { accept: "application/json", ...(options.body ? {"content-type":"application/json"} : {}) };
  // if: explique le rôle de cette fonction et les données qu'elle traite.
  if (options.method && options.method !== "GET") {
    const csrf = window.QUALEXA_CSRF_TOKEN?.() || document.querySelector('meta[name="csrf-token"]')?.content;
    if (csrf) headers["x-csrf-token"] = csrf;
  }
  const response = await fetch(ROOT + path, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  // data: explique le rôle de cette fonction et les données qu'elle traite.
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw Object.assign(new Error(data.message || data.error || "QRI_API_ERROR"), { status: response.status, code: data.error });
  return data.data;
}
  // createRiskiApi: explique le rôle de cette fonction et les données qu'elle traite.
export const createRiskiApi = () => Object.freeze({
  list: filters => request("/analyses?" + new URLSearchParams(filters || {})),
  get: id => request("/analyses/" + encodeURIComponent(id)),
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
