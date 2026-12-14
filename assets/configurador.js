/* ==========================================================================
   HiringRoom AutoFill — configurador
   Maneja el perfil, las tarjetas repetibles, el guardado local y la salida
   (userscript, bookmarklet, extensión ZIP y JSON).
   ========================================================================== */

(function () {
  'use strict';

  var G = window.HRGen;
  var UI = window.HRUI;

  if (!G || !UI) {
    console.error('HRGen/HRUI no están disponibles.');
    return;
  }

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  var $$ = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  };

  var STORAGE_KEY = 'hr-autofill-profile-v1';
  var KINDS = ['educations', 'languages', 'posts'];

  var NEW_ITEM = {
    educations: {
      degree: '',
      country: 'Argentina',
      institution: [],
      level: [],
      area: [],
      status: [],
      from: ['', ''],
      to: ['', ''],
      current: false,
      description: '',
    },
    languages: {
      language: [],
      written: [],
      oral: [],
    },
    posts: {
      job: '',
      company: '',
      country: 'Argentina',
      industry: [],
      area: [],
      subarea: [],
      seniority: [],
      from: ['', ''],
      to: ['', ''],
      current: false,
      description: '',
    },
  };

  var EMPTY_MESSAGES = {
    educations:
      '<strong>Todavía no cargaste estudios.</strong> Si no agregás ninguno, el script no toca esta sección. Si la oferta los pide, podés volver y agregarlos.',
    languages:
      '<strong>Sin idiomas cargados.</strong> El script no toca esta sección. La mayoría de las ofertas pide al menos el idioma nativo.',
    posts:
      '<strong>Sin experiencia cargada.</strong> El script no toca esta sección. Agregá al menos el puesto actual si la oferta lo pide.',
  };

  var state = {
    profile: G.clone(G.DEFAULT_PROFILE),
    step: 0,
    generated: null,
    stale: false,
    saveTimer: null,
    loaded: false,
  };

  var form = $('#profile-form');
  var outputs = $('#outputs');
  var fileInput = $('#import-file');

  /* ------------------------------------------------------------------ */
  /* Paths                                                               */
  /* ------------------------------------------------------------------ */

  function getPath(path) {
    return path.split('.').reduce(function (value, key) {
      if (value == null) return undefined;
      return value[key];
    }, state.profile);
  }

  function setPath(path, value) {
    var parts = path.split('.');
    var target = state.profile;
    for (var i = 0; i < parts.length - 1; i++) {
      var key = parts[i];
      if (target[key] == null || typeof target[key] !== 'object') {
        target[key] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      }
      target = target[key];
    }
    target[parts[parts.length - 1]] = value;
  }

  /* ------------------------------------------------------------------ */
  /* Selects                                                             */
  /* ------------------------------------------------------------------ */

  function fillSelect(select, values, selected) {
    var list = values.map(String);
    var current = selected == null ? '' : String(selected);

    if (current && list.indexOf(current) === -1) list.push(current);

    var fragment = document.createDocumentFragment();
    var blank = document.createElement('option');
    blank.value = '';
    blank.textContent = '—';
    fragment.appendChild(blank);

    list.forEach(function (value) {
      var option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      fragment.appendChild(option);
    });

    select.replaceChildren(fragment);
    select.value = current;
  }

  function yearRange(from, to) {
    var years = [];
    for (var year = from; year <= to; year++) years.push(String(year));
    return years;
  }

  function fillStaticSelects() {
    var day = $('[data-birth-day]');
    if (day) fillSelect(day, Array.from({ length: 31 }, function (_, i) { return String(i + 1); }), getPath('personal.birth.day'));

    var month = $('[data-bind="personal.birth.month"]');
    if (month) fillSelect(month, G.MONTHS, getPath('personal.birth.month'));

    var year = $('[data-birth-year]');
    if (year) fillSelect(year, yearRange(1930, 2012), getPath('personal.birth.year'));
  }

  /* ------------------------------------------------------------------ */
  /* Tarjetas repetibles                                                 */
  /* ------------------------------------------------------------------ */

  function templateFor(kind) {
    var id = 'tpl-' + kind.slice(0, -1); // educations -> tpl-education
    return document.getElementById(id);
  }

  function syncCurrent(card) {
    var current = card.querySelector('[data-bool$=".current"]');
    var to = card.querySelector('.date-to');
    if (!current || !to) return;

    var on = !!current.checked;
    card.classList.toggle('is-current', on);
    $$('select', to).forEach(function (select) {
      select.disabled = on;
    });
  }

  function renderEntries(kind) {
    var container = $('[data-entries="' + kind + '"]');
    var template = templateFor(kind);
    if (!container || !template) return;

    var items = state.profile[kind] || [];
    container.innerHTML = '';

    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.innerHTML = EMPTY_MESSAGES[kind];
      container.appendChild(empty);
      return;
    }

    items.forEach(function (item, index) {
      var card = template.content.firstElementChild.cloneNode(true);

      // Reemplaza los índices de la plantilla.
      $$('[data-bind], [data-list], [data-bool], [data-remove]', card).forEach(function (node) {
        ['data-bind', 'data-list', 'data-bool', 'data-remove'].forEach(function (attribute) {
          if (node.hasAttribute(attribute)) {
            node.setAttribute(attribute, node.getAttribute(attribute).replace(/__i__/g, String(index)));
          }
        });
      });

      var slot = card.querySelector('[data-slot]');
      if (slot) slot.textContent = String(index + 1).padStart(2, '0');

      // Primero opciones de selects de fecha, después valores.
      $$('select[data-bind]', card).forEach(function (select) {
        var path = select.getAttribute('data-bind');
        if (select.hasAttribute('data-month')) {
          fillSelect(select, G.MONTHS, getPath(path));
        } else if (select.hasAttribute('data-year')) {
          fillSelect(select, yearRange(1960, 2035), getPath(path));
        }
      });

      $$('[data-bind]', card).forEach(function (node) {
        node.value = getPath(node.getAttribute('data-bind')) || '';
      });

      $$('[data-list]', card).forEach(function (node) {
        var value = getPath(node.getAttribute('data-list'));
        node.value = Array.isArray(value) ? value.join('\n') : '';
      });

      $$('[data-bool]', card).forEach(function (node) {
        node.checked = !!getPath(node.getAttribute('data-bool'));
      });

      var remove = card.querySelector('[data-remove]');
      if (remove) remove.setAttribute('data-index', String(index));

      container.appendChild(card);
      syncCurrent(card);
    });
  }

  function renderAllCards() {
    KINDS.forEach(renderEntries);
    updateCounters();
  }

  function addEntry(kind) {
    state.profile[kind].push(G.clone(NEW_ITEM[kind]));
    renderEntries(kind);
    updateCounters();
    renderSummary();
    markEdited();

    var container = $('[data-entries="' + kind + '"]');
    var last = container ? container.lastElementChild : null;
    if (last) {
      var first = last.querySelector('input, textarea, select');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function removeEntry(kind, index) {
    state.profile[kind].splice(index, 1);
    renderEntries(kind);
    updateCounters();
    renderSummary();
    markEdited();
    UI.toast('Tarjeta eliminada.');
  }

  /* ------------------------------------------------------------------ */
  /* Formulario                                                          */
  /* ------------------------------------------------------------------ */

  function syncForm() {
    $$('[data-bind]').forEach(function (node) {
      if (node.closest('template')) return;
      var value = getPath(node.getAttribute('data-bind'));
      if (node.type === 'radio') {
        node.checked = String(value) === node.value;
      } else if (node.type !== 'checkbox') {
        node.value = value == null ? '' : value;
      }
    });

    $$('[data-list]').forEach(function (node) {
      if (node.closest('template')) return;
      var value = getPath(node.getAttribute('data-list'));
      node.value = Array.isArray(value) ? value.join('\n') : '';
    });

    $$('[data-bool]').forEach(function (node) {
      if (node.closest('template')) return;
      node.checked = !!getPath(node.getAttribute('data-bool'));
    });

    $$('[data-entry]').forEach(syncCurrent);
    updateMessageCount();
  }

  function parseAlternatives(text) {
    var value = String(text || '').trim();

    if (value.charAt(0) === '[') {
      try {
        var parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          return parsed.map(function (item) { return String(item).trim(); }).filter(Boolean);
        }
      } catch (error) {
        // Si no es JSON válido, sigue como texto por líneas.
      }
    }

    return value
      .split(/\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
  }

  function handleFieldChange(event) {
    var node = event.target;
    if (!node.matches('[data-bind], [data-list], [data-bool]')) return;

    if (node.matches('[data-bind]')) {
      setPath(node.getAttribute('data-bind'), node.value);
    } else if (node.matches('[data-list]')) {
      setPath(node.getAttribute('data-list'), parseAlternatives(node.value));
    } else if (node.matches('[data-bool]')) {
      setPath(node.getAttribute('data-bool'), !!node.checked);
      var card = node.closest('[data-entry]');
      if (card) syncCurrent(card);
    }

    updateMessageCount();
    renderSummary();
    markEdited();
    scheduleSave();
  }

  function updateMessageCount() {
    var field = $('[data-bind="additionalMessage"]');
    var output = $('[data-count="additionalMessage"]');
    if (field && output) output.textContent = String(field.value.length);
  }

  function updateCounters() {
    KINDS.forEach(function (kind) {
      var count = (state.profile[kind] || []).length;
      var label = $('[data-count-label="' + kind + '"]');
      if (label) label.textContent = count + ' tarjeta' + (count === 1 ? '' : 's');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Resumen y guardado                                                  */
  /* ------------------------------------------------------------------ */

  function renderSummary() {
    var profile = state.profile;
    var personal = profile.personal;

    var personalReady = !!(
      personal.firstname &&
      personal.lastname &&
      personal.email &&
      personal.dni
    );

    var countPersonal = $('[data-count-personal]');
    if (countPersonal) countPersonal.textContent = personalReady ? 'Listos' : 'Incompletos';
    var countEducations = $('[data-count-educations]');
    if (countEducations) countEducations.textContent = String(profile.educations.length);
    var countLanguages = $('[data-count-languages]');
    if (countLanguages) countLanguages.textContent = String(profile.languages.length);
    var countPosts = $('[data-count-posts]');
    if (countPosts) countPosts.textContent = String(profile.posts.length);

    var warnings = G.validate(profile);
    var box = $('[data-warnings]');
    if (box) {
      box.innerHTML = '';
      if (!warnings.length) {
        var ok = document.createElement('div');
        ok.className = 'ok-line';
        ok.textContent = '✓ Todo listo para generar.';
        box.appendChild(ok);
      } else {
        var list = document.createElement('ul');
        warnings.slice(0, 5).forEach(function (warning) {
          var item = document.createElement('li');
          item.textContent = warning;
          list.appendChild(item);
        });
        if (warnings.length > 5) {
          var more = document.createElement('li');
          more.textContent = 'y ' + (warnings.length - 5) + ' aviso(s) más…';
          list.appendChild(more);
        }
        box.appendChild(list);
      }
    }

    updateStepDone(personalReady, warnings.length);
    updateStale();
  }

  function updateStepDone(personalReady, warningCount) {
    var done = [
      personalReady,
      state.profile.educations.length > 0,
      state.profile.languages.length > 0,
      state.profile.posts.length > 0,
      !!state.generated && !state.stale,
    ];

    $$('[data-step-btn]').forEach(function (button) {
      var index = Number(button.getAttribute('data-step-btn'));
      button.setAttribute('data-done', done[index] ? 'true' : 'false');
    });

    // No hace falta mostrar el número de avisos en otro lado, pero guardamos
    // la referencia por si se agrega un badge más adelante.
    void warningCount;
  }

  function setSaveState(text, isError) {
    var box = $('[data-save-state]');
    if (!box) return;
    box.classList.toggle('is-error', !!isError);
    var label = box.querySelector('span');
    if (label) label.textContent = text;
  }

  function scheduleSave() {
    setSaveState('Guardando…');
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(persist, 450);
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.profile));
      setSaveState('Guardado en este dispositivo');
    } catch (error) {
      setSaveState('No se pudo guardar (modo privado o sin espacio)', true);
    }
  }

  function hydrate() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          state.profile = G.normalizeProfile(parsed);
          state.loaded = true;
          return;
        }
      }
    } catch (error) {
      // Perfil corrupto o localStorage bloqueado: arrancamos vacío.
    }
    state.profile = G.normalizeProfile(G.DEFAULT_PROFILE);
  }

  function hasData() {
    var p = state.profile;
    return !!(
      p.personal.firstname ||
      p.personal.lastname ||
      p.personal.email ||
      p.personal.dni ||
      p.personal.phone ||
      p.additionalMessage ||
      p.educations.length ||
      p.languages.length ||
      p.posts.length ||
      Object.keys(p.personal.links).some(function (key) {
        return !!p.personal.links[key];
      })
    );
  }

  /* ------------------------------------------------------------------ */
  /* Pasos                                                               */
  /* ------------------------------------------------------------------ */

  function showStep(index, options) {
    options = options || {};
    state.step = index;

    $$('[data-step-btn]').forEach(function (button) {
      var selected = Number(button.getAttribute('data-step-btn')) === index;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });

    $$('[data-step-panel]').forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute('data-step-panel')) !== index;
    });

    if (options.scroll !== false) {
      var nav = $('.stepnav');
      if (nav) nav.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    if (options.focus !== false) {
      var panel = $('[data-step-panel="' + index + '"]');
      var heading = panel ? panel.querySelector('h2') : null;
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Salida                                                              */
  /* ------------------------------------------------------------------ */

  function markEdited() {
    if (!state.generated) return;
    state.stale = true;
    updateStale();
  }

  function updateStale() {
    var node = $('[data-stale]');
    if (!node) return;
    node.hidden = !(state.generated && state.stale);
  }

  function generate() {
    var profile = G.normalizeProfile(state.profile);
    state.profile = profile;

    var script;
    try {
      script = G.buildUserscript(profile);
    } catch (error) {
      UI.toast('No se pudo generar el script: ' + error.message);
      return;
    }

    var bookmarklet = G.buildBookmarklet(profile);

    state.generated = {
      profile: profile,
      script: script,
      bookmarklet: bookmarklet,
      json: JSON.stringify(profile, null, 2),
    };
    state.stale = false;

    renderOutputs();
    updateStale();
    renderSummary();

    outputs.hidden = false;
    UI.toast('Script generado. Elegí cómo instalarlo.');

    setTimeout(function () {
      outputs.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      });
      var heading = outputs.querySelector('h2');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }, 60);
  }

  function renderOutputs() {
    if (!state.generated) return;
    var data = state.generated;

    var code = $('[data-code-preview]');
    if (code) {
      var lines = data.script.split('\n');
      code.textContent =
        lines.slice(0, 46).join('\n') + (lines.length > 46 ? '\n…' : '');
    }

    var json = $('[data-json-preview]');
    if (json) {
      var jsonLines = data.json.split('\n');
      json.textContent =
        jsonLines.slice(0, 90).join('\n') + (jsonLines.length > 90 ? '\n…' : '');
    }

    var link = $('[data-bookmarklet]');
    if (link) link.setAttribute('href', data.bookmarklet.href);

    var size = $('[data-bookmarklet-size]');
    if (size) {
      size.textContent =
        'Enlace de ≈ ' +
        Math.round(data.bookmarklet.size / 1024) +
        ' KB. Si el navegador lo rechaza, usá Tampermonkey.';
    }
  }

  function requireGenerated() {
    if (state.generated) return state.generated;
    UI.toast('Primero generá el script (botón “Generar script”).');
    return null;
  }

  function copyWithFeedback(text, message) {
    UI.copy(text).then(function (ok) {
      UI.toast(ok ? message : 'No se pudo copiar. Seleccioná el texto y copiá a mano.');
    });
  }

  function downloadScript() {
    var data = requireGenerated();
    if (!data) return;
    UI.download('hiringroom-autofill.user.js', data.script, 'text/javascript;charset=utf-8');
    UI.toast('Descargando hiringroom-autofill.user.js');
  }

  function downloadJson() {
    var data = state.generated;
    if (!data) return;
    UI.download('profile.json', data.json, 'application/json;charset=utf-8');
    UI.toast('Descargando profile.json');
  }

  function downloadZip() {
    var data = requireGenerated();
    if (!data) return;

    try {
      var files = G.buildExtensionFiles(data.profile, window.HR_ICONS);
      var blob = G.zip(files);
      UI.download('hiringroom-autofill-extension.zip', blob);
      UI.toast('Descargando la extensión. Descomprimila y cargala en chrome://extensions.');
    } catch (error) {
      UI.toast('No se pudo armar el ZIP: ' + error.message);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Importar / exportar / ejemplo / reset                               */
  /* ------------------------------------------------------------------ */

  function renderAll() {
    fillStaticSelects();
    renderAllCards();
    syncForm();
    renderSummary();
  }

  function loadExample() {
    if (hasData() && !window.confirm('Esto reemplaza el perfil que tenés cargado. ¿Seguir?')) {
      return;
    }
    state.profile = G.normalizeProfile(G.clone(G.EXAMPLE_PROFILE));
    renderAll();
    persist();
    showStep(0, { scroll: true, focus: true });
    UI.toast('Ejemplo cargado. Son datos ficticios: cambialos por los tuyos.');
  }

  function resetAll() {
    if (!window.confirm('Se borran los datos guardados en este navegador. ¿Seguir?')) {
      return;
    }
    state.profile = G.normalizeProfile(G.clone(G.DEFAULT_PROFILE));
    state.generated = null;
    state.stale = false;
    outputs.hidden = true;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Nada.
    }
    renderAll();
    showStep(0, { scroll: true, focus: true });
    setSaveState('Sin datos guardados');
    UI.toast('Datos borrados.');
  }

  function exportJson() {
    var json = JSON.stringify(G.normalizeProfile(state.profile), null, 2);
    UI.download('profile.json', json, 'application/json;charset=utf-8');
    UI.toast('Descargando profile.json');
  }

  async function importJson(file) {
    try {
      var text = await file.text();
      var parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('El archivo no contiene un objeto de perfil.');
      }
      state.profile = G.normalizeProfile(parsed);
      renderAll();
      markEdited();
      persist();
      showStep(0, { scroll: true, focus: true });
      UI.toast('Perfil importado desde ' + file.name);
    } catch (error) {
      UI.toast('No se pudo importar: no es un profile.json válido.');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tabs de salida                                                      */
  /* ------------------------------------------------------------------ */

  function initTabs() {
    var tabs = $$('.tabs [data-tab]');
    var panels = $$('[data-panel]');
    if (!tabs.length) return;

    function select(id, focus) {
      tabs.forEach(function (tab) {
        var active = tab.getAttribute('data-tab') === id;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        if (active && focus) tab.focus();
      });
      panels.forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-panel') !== id;
      });
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        select(tab.getAttribute('data-tab'), false);
      });
    });

    var tablist = $('.tabs');
    if (tablist) {
      tablist.addEventListener('keydown', function (event) {
        var current = tabs.findIndex(function (tab) {
          return tab.getAttribute('aria-selected') === 'true';
        });
        if (current < 0) return;

        var next = current;
        if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;

        event.preventDefault();
        select(tabs[next].getAttribute('data-tab'), true);
      });
    }

    select('script', false);
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                             */
  /* ------------------------------------------------------------------ */

  function bind() {
    form.addEventListener('input', handleFieldChange);
    form.addEventListener('change', handleFieldChange);

    document.addEventListener('click', function (event) {
      var target = event.target;

      var stepButton = target.closest('[data-step-btn]');
      if (stepButton && !target.closest('.step-panel')) {
        showStep(Number(stepButton.getAttribute('data-step-btn')));
        return;
      }

      var next = target.closest('[data-next]');
      if (next) {
        showStep(Number(next.getAttribute('data-next')));
        return;
      }

      var prev = target.closest('[data-prev]');
      if (prev) {
        showStep(Number(prev.getAttribute('data-prev')));
        return;
      }

      var add = target.closest('[data-add]');
      if (add) {
        addEntry(add.getAttribute('data-add'));
        return;
      }

      var remove = target.closest('[data-remove]');
      if (remove) {
        var kind = remove.getAttribute('data-remove');
        var index = Number(remove.getAttribute('data-index'));
        removeEntry(kind, index);
        return;
      }

      if (target.closest('[data-generate]')) {
        generate();
        return;
      }

      if (target.closest('[data-example]')) {
        loadExample();
        return;
      }

      if (target.closest('[data-reset]')) {
        resetAll();
        return;
      }

      if (target.closest('[data-export]')) {
        exportJson();
        return;
      }

      if (target.closest('[data-import]')) {
        if (fileInput) fileInput.click();
        return;
      }

      if (target.closest('[data-copy-script]')) {
        var scriptData = requireGenerated();
        if (scriptData) copyWithFeedback(scriptData.script, 'Script copiado al portapapeles.');
        return;
      }

      if (target.closest('[data-copy-bookmarklet]')) {
        var bmData = requireGenerated();
        if (bmData) copyWithFeedback(bmData.bookmarklet.href, 'Enlace del bookmarklet copiado.');
        return;
      }

      if (target.closest('[data-copy-json]')) {
        var jsonData = requireGenerated();
        if (jsonData) copyWithFeedback(jsonData.json, 'JSON copiado al portapapeles.');
        return;
      }

      if (target.closest('[data-download-script]')) {
        downloadScript();
        return;
      }

      if (target.closest('[data-download-json]')) {
        downloadJson();
        return;
      }

      if (target.closest('[data-download-zip]')) {
        downloadZip();
      }
    });

    var stepNav = $('.stepnav');
    if (stepNav) {
      stepNav.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        var nextIndex = state.step + (event.key === 'ArrowRight' ? 1 : -1);
        if (nextIndex < 0 || nextIndex > 4) return;
        showStep(nextIndex);
        var button = $('[data-step-btn="' + nextIndex + '"]');
        if (button) button.focus();
      });
    }

    if (fileInput) {
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (file) importJson(file);
        fileInput.value = '';
      });
    }

    var bookmarklet = $('[data-bookmarklet]');
    if (bookmarklet) {
      bookmarklet.addEventListener('click', function (event) {
        event.preventDefault();
        UI.toast('Arrastrá el botón a la barra de marcadores (o copiá el enlace).');
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  function init() {
    hydrate();
    fillStaticSelects();
    renderAllCards();
    syncForm();
    bind();
    initTabs();
    renderSummary();
    showStep(0, { scroll: false, focus: false });

    if (state.loaded) {
      setSaveState('Perfil recuperado de este navegador');
    } else {
      setSaveState('Sin datos guardados todavía');
    }
  }

  init();
})();
