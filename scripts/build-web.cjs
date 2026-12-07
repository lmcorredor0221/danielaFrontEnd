#!/usr/bin/env node
/* Build the static Daniela frontend without demo seed or repository metadata. */
const fs = require('node:fs');
const path = require('node:path');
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
console.log(`[build-web] ${copied} archivos estáticos preparados en dist/`);
