// Genera los assets del sitio a partir del template del userscript:
//   src/userscript.template.js  ->  assets/userscript.template.js
//   assets/icon128.png          ->  assets/icons.js
//
// Uso:  node tools/build.mjs
//
// El template NO tiene datos personales: el perfil se inyecta en el navegador
// cuando cada usuario genera su propia copia.

import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const templatePath = join(root, 'src', 'userscript.template.js');
const template = readFileSync(templatePath, 'utf8');

const marker = '__HR_PROFILE__';
const markerCount = template.split(marker).length - 1;
if (markerCount !== 1) {
  throw new Error(
    `El template debe contener exactamente un ${marker} (encontrados: ${markerCount}).`
  );
}

// Verifica que el template (con un perfil vacío) sea JS sintácticamente válido.
try {
  // eslint-disable-next-line no-new-func
  new Function(template.replace(marker, '{}'));
} catch (error) {
  throw new Error(`El template no compila: ${error.message}`);
}

const version = /@version\s+([0-9A-Za-z._-]+)/.exec(template)?.[1] ?? '0.0.0';
const bytes = Buffer.byteLength(template);

const out = `/* Generado por tools/build.mjs — no editar a mano.
   Fuente: src/userscript.template.js (v${version}, ${bytes} bytes).
   El marcador __HR_PROFILE__ se reemplaza en el navegador por el perfil
   de cada usuario. Este archivo no contiene datos personales. */
window.HR_TEMPLATE_VERSION = ${JSON.stringify(version)};
window.HR_TEMPLATE = ${JSON.stringify(template)};
`;

writeFileSync(join(root, 'assets', 'userscript.template.js'), out, 'utf8');

writeFileSync(
  join(root, 'assets', 'version.js'),
  `window.HR_VERSION = ${JSON.stringify(version)};\n`,
  'utf8'
);

const icon128 = readFileSync(join(root, 'assets', 'icon128.png')).toString('base64');
const icon48 = readFileSync(join(root, 'assets', 'icon48.png')).toString('base64');

const icons = `/* Generado por tools/build.mjs — iconos en base64 para armar el ZIP. */
window.HR_ICONS = {
  "icon128.png": ${JSON.stringify(icon128)},
  "icon48.png": ${JSON.stringify(icon48)}
};
`;

writeFileSync(join(root, 'assets', 'icons.js'), icons, 'utf8');

console.log(`OK  template v${version} (${bytes} bytes)`);
console.log(`OK  assets/userscript.template.js (${statSync(join(root, 'assets', 'userscript.template.js')).size} bytes)`);
console.log(`OK  assets/icons.js (${statSync(join(root, 'assets', 'icons.js')).size} bytes)`);
