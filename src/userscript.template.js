// ==UserScript==
// @name         HiringRoom · AutoFill
// @namespace    https://javiermedina.tech
// @version      1.3.0
// @description  Crea y rellena educación, idiomas y experiencia en el formulario de HiringRoom (estándar y microsite). No envía la postulación.
// @author       Javier Medina
// @match        https://hiringroom.com/jobs/get_vacancy/*/candidates/new*
// @match        https://*.hiringroom.com/jobs/get_vacancy/*/candidates/new*
// @match        https://hiringroom.com/jobs/microsite/*/new*
// @match        https://*.hiringroom.com/jobs/microsite/*/new*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

/* ------------------------------------------------------------------
  USO
  1. Reemplazá TODO el contenido de tu script de Tampermonkey por este
     archivo (no lo pegues dentro de otro IIFE).
  2. Abrí la postulación. El panel aparece arriba a la derecha.
     El formulario ahora tiene 3 pasos:
       #step1 = Importa tu CV
       #step2 = Datos Personales
       #step3 = Información adicional
     El script navega solo entre #step2 y #step3. No envía nada.
  3. "Diagnóstico" -> imprime las opciones reales de cada desplegable
     en la consola (F12). Sirve para copiar los textos exactos.
  4. Ajustá PROFILE (los arrays admiten alternativas, se prueban en orden).
  5. "Rellenar". Revisá y clickeá "Enviar postulación" vos.
  ---------------------------------------------------------------- */

const PROFILE = __HR_PROFILE__;

/* ==================== utilidades DOM ==================== */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const q = (sel, root = document) => root.querySelector(sel);
const qa = (sel, root = document) => [...root.querySelectorAll(sel)];
const visible = (el) => !!el && el.getClientRects().length > 0;

const MOUSE = { bubbles: true, cancelable: true, view: window, button: 0 };

function setNativeValue(el, value) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

const selInput = (id) => q(`input[id="${id}"]`);
const selBox = (input) =>
  input.closest('[class*="custom-hr-select-container"]') || input.parentElement;
const isDisabled = (box) => !!q('[class*="__control--is-disabled"]', box);

let LOG = null;
let STATS = { ok: 0, warn: 0, err: 0 };
let ABORT = false;

/* ==================== navegación por pasos ==================== */

/* El formulario ahora es un wizard: #step1 CV, #step2 datos personales,
   #step3 información adicional (educación, idiomas, experiencia, redes). */
function stepShown(n) {
  if (n === 2) return visible(document.getElementById('firstname'));
  if (n === 3) {
    return qa('h5').some((h) => visible(h) && /Añadir educación/i.test(h.textContent));
  }
  return true;
}

async function gotoStep(n, timeout = 6000) {
  const hash = `#step${n}`;
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (ABORT) return false;
    if (location.hash !== hash) location.hash = hash;
    await sleep(150);
    if (location.hash === hash && stepShown(n)) return true;
  }
  log(`No pude ir al paso ${n}`, 'warn');
  return false;
}

function stop() {
  if (ABORT) return;
  ABORT = true;
  log('Detenido por el usuario', 'warn');
}

function log(msg, level = 'info') {
  if (level === 'ok') STATS.ok++;
  else if (level === 'warn') STATS.warn++;
  else if (level === 'err') STATS.err++;
  const line = document.createElement('div');
  line.className = 'hrl ' + level;
  line.textContent = msg;
  if (LOG) {
    LOG.appendChild(line);
    LOG.scrollTop = LOG.scrollHeight;
  }
  console.log('[HR-FILL]', msg);
  return msg;
}

function fire(el) {
  if (!el) return;
  const fire1 = (type, Ctor, extra = {}) => {
    try {
      el.dispatchEvent(new Ctor(type, { ...MOUSE, ...extra }));
    } catch {
      el.dispatchEvent(new MouseEvent(type, MOUSE));
    }
  };
  fire1('pointerdown', PointerEvent, { buttons: 1, pointerId: 1, isPrimary: true });
  fire1('mousedown', MouseEvent, { buttons: 1 });
  fire1('pointerup', PointerEvent, { buttons: 0, pointerId: 1, isPrimary: true });
  fire1('mouseup', MouseEvent);
  fire1('click', MouseEvent);
}

/* Un solo click: evita que un re-render entre eventos desmonte la opción. */
function chooseOption(el) {
  if (!el) return;
  el.dispatchEvent(new MouseEvent('click', MOUSE));
}

/* ---- react-select: clase custom-hr-select, sin role=option ---- */

const OPTION_SEL = '.custom-hr-select__option';

const controlOf = (input) => q('[class*="__control"]', selBox(input));

function isOpen(input) {
  const c = controlOf(input);
  return !!c && /menu-is-open/.test(c.className);
}

function optionsFor(input) {
  return qa(OPTION_SEL, selBox(input));
}

async function closeMenu(input) {
  input.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      which: 27,
      bubbles: true,
    })
  );
  await sleep(80);
  if (!isOpen(input)) return;
  fire(controlOf(input) || selBox(input));
  await sleep(80);
}

async function closeAllMenus() {
  for (const input of qa('[class*="custom-hr-select-container"] input[id]')) {
    if (isOpen(input)) await closeMenu(input);
  }
}

async function openMenu(input) {
  if (ABORT) return false;
  const box = selBox(input);
  if (isDisabled(box)) return false;
  if (optionsFor(input).length) return true;

  const targets = [
    controlOf(input),
    q('[class*="__value-container"]', box),
    q('[class*="__indicator"]', box),
    box,
  ].filter(Boolean);

  for (const target of targets) {
    fire(target);
    for (let i = 0; i < 12; i++) {
      if (optionsFor(input).length) return true;
      if (ABORT) return false;
      await sleep(40);
    }
  }

  try {
    input.focus({ preventScroll: true });
  } catch {
    input.focus();
  }
  input.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      code: 'ArrowDown',
      keyCode: 40,
      which: 40,
      bubbles: true,
    })
  );
  for (let i = 0; i < 15; i++) {
    if (optionsFor(input).length) return true;
    if (ABORT) return false;
    await sleep(40);
  }
  return false;
}

/* Puntúa la opción: exacta > empieza con > mismas palabras.
   Evita que "Tecnología" matchee "Biotecnología". */
function scoreOption(text, wanted) {
  const t = norm(text);
  const w = norm(wanted);
  if (!t || !w) return -1;
  if (t === w) return 100;
  if (t.startsWith(w)) return 80 - Math.min(20, t.length - w.length);

  const tt = t.split(/[^a-z0-9]+/).filter(Boolean);
  const ww = w.split(/[^a-z0-9]+/).filter(Boolean);
  if (ww.length && ww.every((x) => tt.includes(x))) {
    return 60 - Math.min(20, t.length - w.length);
  }
  return -1;
}

function matchOption(input, wanted) {
  let best = null;
  let bestScore = 0;
  for (const el of optionsFor(input)) {
    const s = scoreOption(el.textContent, wanted);
    if (s > bestScore) {
      best = el;
      bestScore = s;
    }
  }
  return best;
}

async function commitViaKeyboard(input, label) {
  try {
    input.focus({ preventScroll: true });
  } catch {
    input.focus();
  }
  setNativeValue(input, label);
  await sleep(280);
  input.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
    })
  );
  await sleep(180);
}

async function setSelect(id, wanted, { silent = false, wait = 0, optional = false } = {}) {
  const candidates = (Array.isArray(wanted) ? wanted : [wanted]).filter(Boolean);
  if (!candidates.length) return true;
  if (ABORT) return false;

  let input = selInput(id);
  if (!input) {
    if (optional) return true;
    if (!silent) log(`${id}: no existe en la página`, 'warn');
    return false;
  }

  if (wait) {
    await waitEnabled(id, wait);
    if (ABORT) return false;
    input = selInput(id);
    if (!input) {
      if (optional) return true;
      if (!silent) log(`${id}: no existe en la página`, 'warn');
      return false;
    }
  }

  const box = selBox(input);
  const current = q('[class*="__single-value"]', box)?.textContent?.trim();
  if (current && candidates.some((c) => norm(current) === norm(c))) {
    if (!silent) log(`${id}: ya estaba "${current}"`, 'ok');
    return true;
  }

  if (isDisabled(box)) {
    if (!silent) log(`${id}: deshabilitado`, 'warn');
    return false;
  }

  let opened = await openMenu(input);
  for (let i = 0; i < 2 && !opened && !ABORT; i++) {
    await sleep(500);
    opened = await openMenu(input);
  }
  if (ABORT) return false;
  if (!opened) {
    if (!silent) log(`${id}: no logré abrir el menú`, 'err');
    return false;
  }

  let hit = null;
  for (const cand of candidates) {
    hit = matchOption(input, cand);
    if (hit) break;
  }

  if (!hit) {
    const avail = optionsFor(input).map((o) => o.textContent.trim());
    window.__hrOptions = window.__hrOptions || {};
    window.__hrOptions[id] = avail;
    await closeAllMenus();
    if (!silent) {
      const preview = avail.slice(0, 12).join(' | ');
      log(`${id}: sin match para ${JSON.stringify(candidates)}`, 'err');
      if (avail.length) log(`   opciones: ${preview}${avail.length > 12 ? ' …' : ''}`, 'info');
    }
    return false;
  }

  const target = hit.textContent.trim();
  chooseOption(hit);
  await sleep(170);

  let after = q('[class*="__single-value"]', box)?.textContent?.trim();
  if (!after || norm(after) !== norm(target)) {
    if (ABORT) return false;
    if (!input.readOnly) {
      await commitViaKeyboard(input, target);
      after = q('[class*="__single-value"]', box)?.textContent?.trim();
    }
  }

  const ok = !!after && norm(after) === norm(target);
  if (!silent) {
    if (ok) log(`${id}: ${after}`, 'ok');
    else if (after) log(`${id}: quedó "${after}" (se intentó "${target}")`, 'err');
    else log(`${id}: no se pudo verificar`, 'warn');
  }
  return ok;
}

function setText(id, value) {
  if (!value) return true;
  const el = document.getElementById(id) || q(`[name="${id}"]`);
  if (!el) return log(`${id}: no encontrado`, 'warn');
  if (el.value === String(value)) return true;
  el.focus();
  setNativeValue(el, String(value));
  el.blur();
  log(`${id}: ${value}`, 'ok');
  return true;
}

/* Campos que existen en algunos formularios (microsite) y en otros no. */
function setOptionalText(id, value) {
  if (!value) return true;
  if (!document.getElementById(id)) return true;
  return setText(id, value);
}

/* El teléfono tiene id duplicado: el readonly de intl-tel-input y el
   input type="number" real. Hay que escribir en el segundo. */
function setPhone(id, value) {
  if (!value) return;
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return;
  const el =
    q(`input[id="${id}"][type="number"]`) ||
    qa(`input[id="${id}"]`).find((e) => e.type !== 'tel');
  if (!el) return log(`${id}: no encontrado`, 'warn');
  if (el.value === digits) return;
  el.focus();
  setNativeValue(el, digits);
  el.blur();
  log(`${id}: ${digits}`, 'ok');
}

function setCheckbox(id, wanted) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.checked !== !!wanted) el.click();
}

function setRadio(name, value) {
  const el = q(`input[type="radio"][name="${name}"][value="${value}"]`);
  if (!el) return log(`${name}: radio "${value}" no encontrado`, 'warn');
  if (!el.checked) el.click();
  log(`${name}: ${value}`, 'ok');
}

function descTextarea(prefix, i) {
  const label = q(`label[for="${prefix}.${i}.descript"]`);
  let el = label;
  while (el && !el.querySelector('textarea')) el = el.parentElement;
  return el ? el.querySelector('textarea') : null;
}

function setDesc(prefix, i, value) {
  if (!value) return;
  const el = descTextarea(prefix, i);
  if (!el) return log(`${prefix}.${i}.descript: textarea no encontrado`, 'warn');
  if (el.value === value) return;
  setNativeValue(el, value);
  log(`${prefix}.${i}.descript: ok`, 'ok');
}

async function waitEnabled(id, timeout = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const input = selInput(id);
    if (input && !isDisabled(selBox(input))) return true;
    await sleep(100);
  }
  return false;
}

/* ==================== crear tarjetas ==================== */

const ADD_LABEL = {
  educations: 'Añadir educación',
  languages: 'Añadir idioma',
  posts: 'Añadir experiencia',
};

function cardCount(kind) {
  const suffix = kind === 'educations' ? '.degree' : kind === 'languages' ? '.language' : '.job';
  return qa(`input[id^="${kind}."][id$="${suffix}"]`).length;
}

function findClickable(label) {
  const nodes = qa('h5, button, a, span, div');
  for (const el of nodes) {
    if (!visible(el)) continue;
    const t = el.textContent.replace(/\s+/g, ' ').trim();
    if (t.length > label.length + 3) continue;
    if (t.replace(/^\+\s*/, '') === label) return el;
  }
  return null;
}

async function ensureCards(kind, target) {
  if (target <= 0) return;
  let guard = 0;
  while (cardCount(kind) < target && guard++ < 12) {
    if (ABORT) return;
    const btn = findClickable(ADD_LABEL[kind]);
    if (!btn) {
      log(`No encontré "${ADD_LABEL[kind]}"`, 'warn');
      return;
    }
    const before = cardCount(kind);
    btn.click();
    for (let i = 0; i < 50 && cardCount(kind) === before && !ABORT; i++) await sleep(50);
    if (cardCount(kind) === before) {
      log(`"${ADD_LABEL[kind]}" no creó tarjeta`, 'warn');
      return;
    }
    await sleep(150);
  }
  log(`${kind}: ${cardCount(kind)} tarjeta(s) listas`, 'ok');
}

async function ensureSocials() {
  if (q('#url_website') || q('#url_twitter') || q('#url_facebook')) return;
  const btn = findClickable('Añadir otra red social');
  if (!btn) return;
  btn.click();
  for (let i = 0; i < 30 && !q('#url_website') && !ABORT; i++) await sleep(50);
}

async function ensureMessage() {
  if (!PROFILE.additionalMessage) return;
  if (q('textarea[placeholder="Mensaje adicional"]')) return;
  const btn = findClickable('Añadir mensaje adicional');
  if (!btn) return;
  btn.click();
  for (let i = 0; i < 30 && !q('textarea[placeholder="Mensaje adicional"]') && !ABORT; i++) await sleep(50);
}

/* ==================== rutinas ==================== */

async function fillPersonal() {
  const p = PROFILE.personal;
  log('— Datos personales —');

  setText('firstname', p.firstname);
  setText('lastname', p.lastname);
  setText('email', p.email);
  setText('emailConfirm', p.emailConfirm || p.email);
  if (!p.email) log('email: vacío en PROFILE (obligatorio: "Continuar" no avanza)', 'err');
  setText('dni', p.dni);
  if (!p.dni) log('dni: vacío en PROFILE (obligatorio)', 'err');
  setPhone('phone', p.phone);
  setPhone('phone_2', p.phone2);

  await setSelect('type_doc', p.docType);
  await setSelect('type_phone_1', p.phoneType);

  await setSelect('gender', p.gender);
  await setSelect('nationality', p.nationality, { optional: true });

  await setSelect('location.country', p.location.country, { optional: true });
  await setSelect('location.province', p.location.province, { optional: true, wait: 3000 });
  await setSelect('location.city', p.location.city, { optional: true, wait: 3000 });

  setOptionalText('permanent_address', p.permanent_address);

  await setSelect('bornObj.day', p.birth.day);
  await setSelect('bornObj.month', p.birth.month);
  await setSelect('bornObj.year', p.birth.year);
}

async function fillEducations() {
  log('— Educación —');
  setRadio('high_school_data', PROFILE.personal.highSchool);
  await ensureCards('educations', PROFILE.educations.length);

  for (let i = 0; i < PROFILE.educations.length; i++) {
    const e = PROFILE.educations[i];
    if (!selInput(`educations.${i}.degree`)) {
      log(`  [educación ${i + 1}] no existe`, 'warn');
      continue;
    }
    log(`  [educación ${i + 1}]`);

    setText(`educations.${i}.degree`, e.degree);
    await setSelect(`educations.${i}.locality`, e.country);
    await setSelect(`educations.${i}.intitution`, e.institution, { wait: 2500 });
    await setSelect(`educations.${i}.study_level`, e.level);
    await setSelect(`educations.${i}.area_education`, e.area);
    await setSelect(`educations.${i}.study_status`, e.status);

    await setSelect(`educations.${i}.from_month`, e.from[0]);
    await setSelect(`educations.${i}.from_year`, e.from[1]);

    setCheckbox(`educations.${i}.actual_education`, e.current);
    await sleep(200);

    if (!e.current) {
      await setSelect(`educations.${i}.to_month`, e.to[0], { wait: 2500 });
      await setSelect(`educations.${i}.to_year`, e.to[1], { wait: 2500 });
    }
    setDesc('educations', i, e.description);
  }
}

async function fillLanguages() {
  log('— Idiomas —');

  const langInputs = () => qa('input[id^="languages."][id$=".language"]');
  const rowValue = (input) =>
    q('[class*="__single-value"]', selBox(input))?.textContent?.trim() || '';

  for (const l of PROFILE.languages) {
    if (ABORT) return;
    const wanted = (Array.isArray(l.language) ? l.language : [l.language]).filter(Boolean);
    if (!wanted.length) continue;

    // 1) Fila que ya tiene ese idioma (puede estar deshabilitada, p. ej. el Inglés fijo del microsite).
    let input = langInputs().find((inp) => {
      const cur = rowValue(inp);
      return cur && wanted.some((w) => norm(cur) === norm(w));
    });

    // 2) Fila vacía y habilitada.
    if (!input) {
      input = langInputs().find((inp) => !rowValue(inp) && !isDisabled(selBox(inp)));
    }

    // 3) Crear una fila nueva.
    if (!input) {
      const btn = findClickable('Añadir idioma');
      if (!btn) {
        log(`Idioma ${wanted.join(' / ')}: no encontré "Añadir idioma"`, 'warn');
        continue;
      }
      const before = langInputs().length;
      btn.click();
      for (let i = 0; i < 40 && langInputs().length === before && !ABORT; i++) await sleep(50);
      input = langInputs()[before] || langInputs()[langInputs().length - 1];
    }

    if (!input) {
      log(`Idioma ${wanted.join(' / ')}: no se creó la fila`, 'warn');
      continue;
    }

    const base = input.id.replace(/\.language$/, '');
    log(`  [idioma ${base}]`);
    await setSelect(`${base}.language`, l.language);
    await setSelect(`${base}.writtenLevel`, l.written, { wait: 2500 });
    await setSelect(`${base}.oralLevel`, l.oral, { wait: 2500 });
  }
}

async function fillPosts() {
  log('— Experiencia laboral —');
  await ensureCards('posts', PROFILE.posts.length);

  for (let i = 0; i < PROFILE.posts.length; i++) {
    const p = PROFILE.posts[i];
    if (!selInput(`posts.${i}.job`)) {
      log(`  [experiencia ${i + 1}] no existe`, 'warn');
      continue;
    }
    log(`  [experiencia ${i + 1}: ${p.job}]`);

    setText(`posts.${i}.job`, p.job);
    setText(`posts.${i}.company`, p.company);

    await setSelect(`posts.${i}.locality`, p.country);
    await setSelect(`posts.${i}.industry`, p.industry);
    await setSelect(`posts.${i}.area`, p.area);
    await setSelect(`posts.${i}.subarea`, p.subarea, { wait: 3000 });
    await setSelect(`posts.${i}.seniority`, p.seniority);

    await setSelect(`posts.${i}.from_month`, p.from[0]);
    await setSelect(`posts.${i}.from_year`, p.from[1]);

    setCheckbox(`posts.${i}.actual_job`, p.current);
    await sleep(200);

    if (!p.current) {
      await setSelect(`posts.${i}.to_month`, p.to[0], { wait: 2500 });
      await setSelect(`posts.${i}.to_year`, p.to[1], { wait: 2500 });
    }
    setDesc('posts', i, p.description);
  }
}

async function fillExtras() {
  log('— Expectativas —');

  setOptionalText('desiredSalary', PROFILE.desiredSalary);

  await ensureSocials();
  setOptionalText('url_linkedin', PROFILE.personal.links.linkedin);
  setOptionalText('url_website', PROFILE.personal.links.website);
  setOptionalText('url_facebook', PROFILE.personal.links.facebook);
  setOptionalText('url_twitter', PROFILE.personal.links.twitter);

  await ensureMessage();
  const ta = q('textarea[placeholder="Mensaje adicional"]');
  if (ta && PROFILE.additionalMessage && ta.value !== PROFILE.additionalMessage) {
    setNativeValue(ta, PROFILE.additionalMessage);
    log('additional_message: ok', 'ok');
  }

  if (PROFILE.acceptTerms) {
    setCheckbox('termsConditions.hiring', true);
    log('términos: aceptados', 'ok');
  }

  const cv = q('input[type="file"][name="resume"]');
  if (cv && !cv.files?.length) {
    log('Currículum: revisá que el PDF esté adjunto (no se puede automatizar).', 'warn');
  }
}

async function diagnose() {
  ABORT = false;
  if (LOG) LOG.textContent = '';
  log('Diagnóstico…');

  const out = {};

  const collectStep = async (n) => {
    await gotoStep(n);
    const ids = qa('[class*="custom-hr-select-container"]')
      .map((c) => q('input[id]', c)?.id)
      .filter(Boolean)
      .filter((id, i, a) => a.indexOf(id) === i);

    for (const id of ids) {
      if (ABORT) return;
      const input = selInput(id);
      if (!input) continue;
      const box = selBox(input);
      const current = q('[class*="__single-value"]', box)?.textContent?.trim();
      if (current) continue;
      if (isDisabled(box)) {
        out[id] = { disabled: true };
        continue;
      }

      if (!(await openMenu(input))) {
        out[id] = { error: 'no abrió' };
        log(`${id}: no abrió`, 'err');
        continue;
      }
      const list = optionsFor(input).map((o) => o.textContent.trim()).slice(0, 400);
      out[id] = list;
      log(`${id}: ${list.length} opciones`, 'ok');
      await closeAllMenus();
    }
  };

  await collectStep(2);
  await collectStep(3);

  window.__hrOptions = out;
  console.log('[HR-FILL] opciones', out);
  log(`${Object.keys(out).length} desplegables volcados en window.__hrOptions`, 'ok');
  return out;
}

async function fillAll() {
  if (LOG) LOG.textContent = '';
  STATS = { ok: 0, warn: 0, err: 0 };
  window.__hrOptions = {};
  log('Rellenando…');

  try {
    await gotoStep(2);
    await fillPersonal();

    await gotoStep(3);
    await fillEducations();
    await fillLanguages();
    await fillPosts();
    await fillExtras();
  } catch (e) {
    log('Excepción: ' + (e?.message || e), 'err');
    console.error(e);
  }

  const level = STATS.err ? 'warn' : 'ok';
  log(`— Fin: ${STATS.ok} ok · ${STATS.warn} avisos · ${STATS.err} errores —`, level);
  log('Revisá y clickeá "Enviar postulación" vos.', 'info');
}

/* ==================== UI ==================== */

const CSS = `
#hr-panel{position:fixed;top:84px;right:16px;width:380px;max-width:calc(100vw - 32px);
  background:#0f172a;color:#e2e8f0;border:1px solid #1e293b;border-radius:12px;
  box-shadow:0 18px 40px rgba(0,0,0,.35);font:13px/1.45 system-ui,Segoe UI,Arial;z-index:2147483647}
#hr-panel.min .hrb{display:none}
#hr-panel .hrh{display:flex;align-items:center;justify-content:space-between;
  padding:10px 12px;border-bottom:1px solid #1e293b;font-weight:600}
#hr-panel .hrh button{background:transparent;border:0;color:#94a3b8;font-size:16px;cursor:pointer;padding:0 4px}
#hr-panel .hrb{padding:10px}
#hr-panel .hrb>button{width:100%;margin-bottom:8px;padding:9px 12px;border-radius:8px;
  border:1px solid #334155;background:#1e293b;color:#e2e8f0;font:inherit;font-weight:600;cursor:pointer}
#hr-panel .hrb>button:hover{border-color:#475569;background:#243247}
#hr-panel .hrb>button:disabled{opacity:.55;cursor:default}
#hr-panel .hrb>button.primary{background:#0a84ff;border-color:#0a84ff;color:#fff}
#hr-panel .hrb>button.primary:hover:not(:disabled){background:#2b93ff}
#hr-panel .hrb>button.danger{background:#7f1d1d;border-color:#991b1b;color:#fecaca}
#hr-panel .hrb>button.danger:hover:not(:disabled){background:#991b1b}
#hr-log{max-height:36vh;overflow:auto;background:#0b1220;border:1px solid #1e293b;
  border-radius:8px;padding:8px;font:11px/1.5 ui-monospace,Consolas,monospace;
  white-space:pre-wrap;word-break:break-word}
#hr-log .hrl{padding:1px 0}
#hr-log .ok{color:#4ade80}
#hr-log .warn{color:#fbbf24}
#hr-log .err{color:#f87171}
#hr-log .info{color:#94a3b8}
`;

function panel() {
  if (document.getElementById('hr-panel')) return;
  if (!document.head || !document.body) return;

  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);

  const wrap = document.createElement('div');
  wrap.id = 'hr-panel';
  wrap.innerHTML = [
    '<div class="hrh"><span>HiringRoom · AutoFill</span>',
    '<button id="hr-min" title="Minimizar">–</button></div>',
    '<div class="hrb">',
    '<button id="hr-prof" title="Volcar las tarjetas actuales a PROFILE en consola">1 · Leer tarjetas -> consola</button>',
    '<button id="hr-diag">2 · Diagnóstico (opciones)</button>',
    '<button id="hr-fill" class="primary">3 · Rellenar formulario</button>',
    '<button id="hr-stop" class="danger">Detener</button>',
    '<button id="hr-copy">Copiar log</button>',
    '<div id="hr-log"></div>',
    '</div>',
  ].join('');
  document.body.appendChild(wrap);

  LOG = document.getElementById('hr-log');

  document.getElementById('hr-min').onclick = () => wrap.classList.toggle('min');

  document.getElementById('hr-fill').onclick = (ev) => {
    ev.target.disabled = true;
    fillAll().finally(() => (ev.target.disabled = false));
  };
  document.getElementById('hr-stop').onclick = () => stop();
  document.getElementById('hr-diag').onclick = (ev) => {
    ev.target.disabled = true;
    diagnose().finally(() => (ev.target.disabled = false));
  };
  document.getElementById('hr-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(LOG.innerText);
      log('log copiado', 'ok');
    } catch {
      log('no se pudo copiar', 'warn');
    }
  };
  document.getElementById('hr-prof').onclick = () => readCards();
}

/* Vuelca lo que haya en pantalla en formato PROFILE, para copiar/pegar */
async function readCards() {
  await gotoStep(3);

  const val = (id) => {
    const input = selInput(id);
    if (!input) return '';
    const box = selBox(input);
    return q('[class*="__single-value"]', box)?.textContent?.trim() || '';
  };
  const tv = (id) => (document.getElementById(id)?.value || '').trim();

  const educations = [];
  for (let i = 0; selInput(`educations.${i}.degree`); i++) {
    educations.push({
      degree: tv(`educations.${i}.degree`),
      country: val(`educations.${i}.locality`),
      institution: [val(`educations.${i}.intitution`)],
      level: [val(`educations.${i}.study_level`)],
      area: [val(`educations.${i}.area_education`)],
      status: [val(`educations.${i}.study_status`)],
      from: [val(`educations.${i}.from_month`), val(`educations.${i}.from_year`)],
      to: [val(`educations.${i}.to_month`), val(`educations.${i}.to_year`)],
      current: !!document.getElementById(`educations.${i}.actual_education`)?.checked,
      description: descTextarea('educations', i)?.value || '',
    });
  }

  const languages = [];
  for (let i = 0; selInput(`languages.${i}.language`); i++) {
    languages.push({
      language: [val(`languages.${i}.language`)],
      written: [val(`languages.${i}.writtenLevel`)],
      oral: [val(`languages.${i}.oralLevel`)],
    });
  }

  const posts = [];
  for (let i = 0; selInput(`posts.${i}.job`); i++) {
    posts.push({
      job: tv(`posts.${i}.job`),
      company: tv(`posts.${i}.company`),
      country: val(`posts.${i}.locality`),
      industry: [val(`posts.${i}.industry`)],
      area: [val(`posts.${i}.area`)],
      subarea: [val(`posts.${i}.subarea`)],
      seniority: [val(`posts.${i}.seniority`)],
      from: [val(`posts.${i}.from_month`), val(`posts.${i}.from_year`)],
      to: [val(`posts.${i}.to_month`), val(`posts.${i}.to_year`)],
      current: !!document.getElementById(`posts.${i}.actual_job`)?.checked,
      description: descTextarea('posts', i)?.value || '',
    });
  }

  const snapshot = { educations, languages, posts };
  console.log('[HR-FILL] snapshot', snapshot);
  console.log(JSON.stringify(snapshot, null, 2));
  log('Snapshot en consola (F12). Copialo dentro de PROFILE.', 'ok');
  return snapshot;
}

function boot() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', panel, { once: true });
  } else {
    panel();
  }
  new MutationObserver(() => {
    if (!document.getElementById('hr-panel')) panel();
  }).observe(document.documentElement, { childList: true, subtree: true });
}

boot();
window.hrAutoFill = { fillAll, diagnose, readCards, stop, PROFILE };
console.log('[HR-FILL] listo. window.hrAutoFill disponible.');
