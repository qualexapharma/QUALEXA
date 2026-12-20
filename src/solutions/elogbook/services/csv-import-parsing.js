/** Fonctions de parsing CSV sans accès au DOM ni à la base métier. */
export function parseCsvText(textValue) {
  const text = String(textValue || "").replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 1)[0] || "";
  const delimiter = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some(value => value.trim())) rows.push(row);
      row = []; field = "";
    } else field += ch;
  }
  if (quoted) throw new Error("Le fichier contient un champ entre guillemets non fermé.");
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    if (row.some(value => value.trim())) rows.push(row);
  }
  if (rows.length < 2) throw new Error("Le CSV doit contenir une ligne d’en-têtes et au moins une ligne de données.");
  const headers = rows.shift().map(header => header.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("Le fichier contient des en-têtes en double.");
  return rows.map((values, index) => ({
    line: index + 2,
    data: Object.fromEntries(headers.map((header, i) => [header, String(values[i] ?? "").trim()]))
  }));
}

export function parseCsvDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/);
  let date;
  if (match) date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4] || 0), Number(match[5] || 0));
  else date = new Date(text);
  if (Number.isNaN(+date)) return null;
  if (match && (date.getFullYear() !== Number(match[3]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[1]))) return null;
  return date;
}

export function parseCsvBoolean(value) {
  return ["true", "oui", "1", "yes"].includes(String(value || "").trim().toLowerCase());
}
