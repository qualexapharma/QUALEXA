/** Analyse déterministe des fichiers CSV importés dans E-Logbook. */
function detectDelimiter(text) {
  const firstLine = String(text).split(/\r?\n/, 1)[0] || "";
  let quoted = false, semicolons = 0, commas = 0;
  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];
    if (char === '"') {
      if (quoted && firstLine[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted && char === ";") semicolons++;
    else if (!quoted && char === ",") commas++;
  }
  return semicolons >= commas && semicolons > 0 ? ";" : ",";
}

export function parseCsvText(input) {
  if (typeof input !== "string") throw new TypeError("Le contenu CSV doit être une chaîne de caractères.");
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(text);
  const rows = [];
  let cells = [], field = "", quoted = false, line = 1, rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else if (char === "\r" && text[i + 1] === "\n") {
        field += "\n"; i++; line++;
      } else {
        if (char === "\n") line++;
        field += char;
      }
      continue;
    }
    if (char === '"' && field.length === 0) { quoted = true; continue; }
    if (char === delimiter) { cells.push(field); field = ""; continue; }
    if (char === "\r" || char === "\n") {
      cells.push(field); field = "";
      if (cells.some(value => String(value).trim() !== "")) rows.push({ line: rowLine, cells });
      cells = [];
      if (char === "\r" && text[i + 1] === "\n") i++;
      line++; rowLine = line;
      continue;
    }
    if (char === '"') throw new Error("Guillemet inattendu dans un champ non cité.");
    field += char;
  }
  if (quoted) throw new Error("Guillemets non fermé dans le fichier CSV.");
  cells.push(field);
  if (cells.some(value => String(value).trim() !== "")) rows.push({ line: rowLine, cells });
  if (!rows.length) throw new Error("Le fichier CSV doit contenir un en-tête et au moins une ligne de données.");
  const headers = rows[0].cells.map(value => String(value).trim());
  const normalized = headers.map(value => value.toLocaleLowerCase("fr"));
  if (headers.some(value => !value)) throw new Error("Les en-têtes CSV ne peuvent pas être vides.");
  if (new Set(normalized).size !== normalized.length) throw new Error("Le fichier CSV contient des en-têtes en double.");
  if (rows.length < 2) throw new Error("Le fichier CSV doit contenir au moins une ligne de données.");
  return rows.slice(1).map(row => {
    if (row.cells.length > headers.length) throw new Error("Une ligne CSV contient plus de colonnes que l'en-tête.");
    const data = {};
    headers.forEach((header, index) => { data[header] = String(row.cells[index] ?? ""); });
    return { line: row.line, data };
  });
}

export function parseCsvDate(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const french = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (french) {
    const day = Number(french[1]), month = Number(french[2]), year = Number(french[3]);
    const hour = Number(french[4] || 0), minute = Number(french[5] || 0), second = Number(french[6] || 0);
    const date = new Date(year, month - 1, day, hour, minute, second);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day ||
        date.getHours() !== hour || date.getMinutes() !== minute || date.getSeconds() !== second) return null;
    return date;
  }
  if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseCsvBoolean(value) {
  return ["true", "oui", "1", "yes", "vrai", "y"].includes(String(value ?? "").trim().toLocaleLowerCase("fr"));
}
