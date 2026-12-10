#!/usr/bin/env node
/* Build the static Daniela frontend without demo seed or repository metadata. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = ROOT;
const DIST_DIR = path.join(ROOT, 'dist');
const EXCLUDED_DIRS = new Set(['.git', 'coverage', 'dist', 'node_modules', 'playwright-report', 'scripts', 'test-results']);
const EXCLUDED_FILES = new Set(['.editorconfig', '.gitignore', '.nvmrc', '.prettierrc', 'README.md', 'package-lock.json', 'package.json', 'js/data/seed.js']);
fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });
let copied = 0;
function walk(sourceDir, targetDir) {
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) continue;
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(targetDir, entry.name);
    const relative = path.relative(SRC_DIR, sourcePath).split(path.sep).join('/');
    if (!entry.isDirectory() && EXCLUDED_FILES.has(relative)) continue;
    if (entry.isDirectory()) { fs.mkdirSync(targetPath, { recursive: true }); walk(sourcePath, targetPath); }
    else { fs.copyFileSync(sourcePath, targetPath); copied++; }
  }
}
walk(SRC_DIR, DIST_DIR);
const roleManifestPath = path.join(SRC_DIR, 'js', 'role-manifest.json');
const roleManifest = JSON.parse(fs.readFileSync(roleManifestPath, 'utf8'));
const versionedScripts = scripts => scripts.map(scriptPath => {
  const absolutePath = path.join(SRC_DIR, scriptPath);
  if (!fs.existsSync(absolutePath)) throw new Error(`[build-web] No existe el módulo del manifiesto: ${scriptPath}`);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(absolutePath)).digest('hex').slice(0, 16);
  return { path: scriptPath, hash };
});
fs.writeFileSync(path.join(DIST_DIR, 'js', 'role-manifest.json'), JSON.stringify({
  shared: versionedScripts(roleManifest.shared || []),
  roles: Object.fromEntries(Object.entries(roleManifest.roles || {}).map(([role, scripts]) => [role, versionedScripts(scripts)]))
}, null, 2) + '\n');
console.log(`[build-web] ${copied} archivos estáticos preparados en dist/`);
