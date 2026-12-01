// Guardian de privacidad: el repo es PUBLICO. Falla si hay imagenes o videos
// versionados fuera de las rutas permitidas (iconos de la app). Ninguna foto
// de usuario debe llegar nunca a git.
import { execSync } from "node:child_process";

const MEDIA = /\.(jpe?g|png|heic|heif|webp|avif|gif|bmp|tiff?|mp4|mov|webm|m4v|zip)$/i;
const ALLOWED = [/^public\/icons\//];

const tracked = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
const bad = tracked.filter((f) => MEDIA.test(f) && !ALLOWED.some((r) => r.test(f)));

if (bad.length) {
  console.error("Archivos multimedia no permitidos en el repo (es publico):");
  for (const f of bad) console.error("  - " + f);
  console.error("Si es un icono de la app, muevelo a public/icons/.");
  process.exit(1);
}
console.log(`check-privacy: OK (${tracked.length} archivos revisados)`);
