// Deriva el template del sitio a partir del userscript actual del repo.
//
//   node tools/make-template.mjs
//
// Lee ../../autohiringv2.js (el userscript que usa el autor), reemplaza el
// bloque PROFILE por el marcador __HR_PROFILE__ y escribe
// src/userscript.template.js. No modifica el script original.
//
// Después hay que correr: node tools/build.mjs

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, '..');
const repoRoot = join(webRoot, '..');

const sourcePath = process.env.HR_SOURCE || join(repoRoot, 'autohiringv2.js');
const outputPath = join(webRoot, 'src', 'userscript.template.js');

if (!existsSync(sourcePath)) {
  console.error(`No existe el userscript de origen: ${sourcePath}`);
  console.error('Copiá tu script ahí o pasá la ruta con HR_SOURCE=...');
  process.exit(1);
}

const source = readFileSync(sourcePath, 'utf8');
const start = source.indexOf('const PROFILE = {');
const closeMarker = '\n};\n\n/* ==================== utilidades DOM';
const end = source.indexOf(closeMarker, start);

if (start < 0 || end < 0) {
  console.error('No se encontró el bloque PROFILE con los marcadores esperados.');
  console.error('Revisá que el userscript mantenga el mismo formato que la v1.3.0.');
  process.exit(1);
}

const before = source.slice(0, start);
const after = source.slice(end + '\n};'.length);
const template = before + 'const PROFILE = __HR_PROFILE__;' + after;

if (!template.includes('__HR_PROFILE__')) {
  console.error('El template no quedó con el marcador.');
  process.exit(1);
}

writeFileSync(outputPath, template, 'utf8');
console.log(`OK  ${sourcePath}`);
console.log(`OK  ${outputPath} (${Buffer.byteLength(template)} bytes)`);
console.log('Ahora: node tools/build.mjs');
