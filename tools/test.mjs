// Tests de generación (Node, sin navegador).
//   node tools/test.mjs
//
// Verifica que el userscript generado sea sintácticamente válido, que solo
// cambie el bloque PROFILE, que el bookmarklet se pueda decodificar y que el
// ZIP de la extensión se genere con los archivos esperados.

import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

globalThis.window = globalThis;

function load(file) {
  // eslint-disable-next-line no-eval
  eval(readFileSync(join(root, 'assets', file), 'utf8'));
}

load('userscript.template.js');
load('icons.js');
load('generator.js');

const G = globalThis.HRGen;
if (!G) throw new Error('HRGen no se cargó');

let checks = 0;
function ok(condition, label) {
  if (!condition) throw new Error('FALLÓ: ' + label);
  checks += 1;
  console.log('ok  ' + label);
}

const template = globalThis.HR_TEMPLATE;
const example = G.EXAMPLE_PROFILE;
const profile = G.normalizeProfile(example);
const script = G.buildUserscript(example);

ok(template.includes('__HR_PROFILE__'), 'el template conserva el marcador');
ok(!script.includes('__HR_PROFILE__'), 'el script generado no tiene el marcador');
ok(script.startsWith(template.slice(0, template.indexOf('__HR_PROFILE__'))), 'el prefijo no cambia');
ok(
  script.endsWith(
    template.slice(template.indexOf('__HR_PROFILE__') + '__HR_PROFILE__'.length)
  ),
  'el sufijo no cambia'
);
ok(script.includes('"firstname": "Ana"'), 'el perfil se inyectó');

// Sintaxis del userscript completo.
new Function(script);
ok(true, 'el userscript generado compila');

// Extrae el objeto PROFILE y lo parsea como JSON.
const start = script.indexOf('const PROFILE = ') + 'const PROFILE = '.length;
const end = script.indexOf(';\n\n/* ==================== utilidades DOM', start);
ok(start > 0 && end > start, 'se encuentra el bloque PROFILE');
const parsed = JSON.parse(script.slice(start, end));
ok(parsed.personal.firstname === 'Ana', 'el PROFILE inyectado es JSON válido');
ok(parsed.posts.length === 2 && parsed.educations.length === 1, 'las tarjetas se conservan');
ok(parsed.personal.emailConfirm === parsed.personal.email, 'emailConfirm se sincroniza');

// Bookmarklet.
const bookmarklet = G.buildBookmarklet(example);
ok(bookmarklet.href.startsWith('javascript:'), 'el bookmarklet empieza con javascript:');
const decoded = decodeURIComponent(bookmarklet.href.slice('javascript:'.length));
ok(decoded === bookmarklet.code, 'el bookmarklet decodifica al mismo código');
new Function(decoded);
ok(true, 'el código del bookmarklet compila');
ok(!/^\s*\/\//m.test(decoded), 'el bookmarklet no tiene comentarios de línea al inicio de línea');

// ZIP.
mkdirSync(join(root, '.tmp'), { recursive: true });
const files = G.buildExtensionFiles(example, globalThis.HR_ICONS);
const manifest = JSON.parse(files.find((file) => file.name === 'manifest.json').data);
ok(manifest.manifest_version === 3, 'manifest es MV3');
ok(manifest.content_scripts[0].matches.length === 4, 'el manifest incluye las 4 URLs');
ok(files.some((file) => file.name === 'content.js'), 'el ZIP incluye content.js');
ok(files.some((file) => file.name === 'icons/icon128.png'), 'el ZIP incluye el ícono');

const blob = G.zip(files);
const buffer = Buffer.from(await blob.arrayBuffer());
writeFileSync(join(root, '.tmp', 'extension.zip'), buffer);
ok(buffer.readUInt32LE(0) === 0x04034b50, 'el ZIP tiene firma local válida');
ok(buffer.readUInt32LE(buffer.length - 22) === 0x06054b50, 'el ZIP tiene EOCD válido');

// Descomprime el ZIP store-only sin dependencias externas.
function unzipStore(zipBuffer) {
  const eocd = zipBuffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('Sin EOCD');
  const count = zipBuffer.readUInt16LE(eocd + 10);
  let pointer = zipBuffer.readUInt32LE(eocd + 16);
  const out = {};

  for (let i = 0; i < count; i++) {
    if (zipBuffer.readUInt32LE(pointer) !== 0x02014b50) {
      throw new Error('Central directory inválido');
    }
    const nameLength = zipBuffer.readUInt16LE(pointer + 28);
    const extraLength = zipBuffer.readUInt16LE(pointer + 30);
    const commentLength = zipBuffer.readUInt16LE(pointer + 32);
    const compressedSize = zipBuffer.readUInt32LE(pointer + 20);
    const localOffset = zipBuffer.readUInt32LE(pointer + 42);
    const name = zipBuffer
      .slice(pointer + 46, pointer + 46 + nameLength)
      .toString('utf8');

    const localNameLength = zipBuffer.readUInt16LE(localOffset + 26);
    const localExtraLength = zipBuffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    out[name] = zipBuffer.slice(dataStart, dataStart + compressedSize);

    pointer += 46 + nameLength + extraLength + commentLength;
  }

  return out;
}

const extracted = unzipStore(buffer);
const extractedManifest = JSON.parse(extracted['manifest.json'].toString('utf8'));
ok(extractedManifest.name === 'HiringRoom AutoFill', 'el ZIP se descomprime y el manifest se lee');
const content = extracted['content.js'].toString('utf8');
ok(content.includes('"firstname": "Ana"'), 'content.js contiene el perfil');

// Limpieza.
rmSync(join(root, '.tmp'), { recursive: true, force: true });

console.log(`\n${checks} checks OK`);
