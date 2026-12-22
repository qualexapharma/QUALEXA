import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const scopes = ["src/solutions/riski", "src/server/riski"];
const declaration = /^\s*(?:export\s+)?(?:async\s+)?function\s+[A-Za-z_$][\w$]*|^\s*(?:export\s+)?(?:const|let)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>|^\s*async\s+[A-Za-z_$][\w$]*\s*\(/;

/** Parcourt les répertoires de code Q-RISKI pour trouver les fichiers JavaScript. */
async function collectJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectJavaScriptFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(path);
  }
  return files;
}

/** Vérifie qu'une déclaration de fonction est immédiatement précédée d'un commentaire. */
function hasLeadingComment(lines, index) {
  const previous = (lines[index - 1] || "").trim();
  return previous.startsWith("//") || previous.startsWith("*") || previous.endsWith("*/");
}

/** Contrôle les commentaires des fonctions de Q-RISKI et affiche les oublis précis. */
async function main() {
  const files = (await Promise.all(scopes.map(scope => collectJavaScriptFiles(join(root, scope))))).flat();
  const missing = [];
  for (const file of files) {
    const lines = (await readFile(file, "utf8")).split(/\r?\n/);
    lines.forEach((line, index) => {
      if (declaration.test(line) && !hasLeadingComment(lines, index)) {
        missing.push(`${relative(root, file)}:${index + 1}`);
      }
    });
  }
  if (missing.length) {
    process.stderr.write("Fonctions sans commentaire explicatif :\n" + missing.join("\n") + "\n");
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`Contrôle des commentaires Q-RISKI réussi (${files.length} fichiers).\n`);
}

await main();
