/* ==========================================================================
   Página "Código base"
   ========================================================================== */

(function () {
  'use strict';

  var G = window.HRGen;
  var UI = window.HRUI;
  if (!G || !UI) return;

  var source = document.getElementById('source');
  if (!source) return;

  var code = G.buildUserscript(G.DEFAULT_PROFILE);
  source.textContent = code;

  var lines = code.split('\n').length;
  var kb = Math.round(new Blob([code]).size / 1024);

  var metaVersion = document.querySelector('[data-meta-version]');
  if (metaVersion) metaVersion.textContent = G.VERSION;
  var metaLines = document.querySelector('[data-meta-lines]');
  if (metaLines) metaLines.textContent = String(lines);
  var metaSize = document.querySelector('[data-meta-size]');
  if (metaSize) metaSize.textContent = String(kb);

  var copy = document.querySelector('[data-copy-base]');
  if (copy) {
    copy.addEventListener('click', function () {
      UI.copy(code).then(function (ok) {
        UI.toast(ok ? 'Código base copiado.' : 'No se pudo copiar. Seleccioná el texto y copiá a mano.');
      });
    });
  }

  var download = document.querySelector('[data-download-base]');
  if (download) {
    download.addEventListener('click', function () {
      UI.download('hiringroom-autofill-base.user.js', code, 'text/javascript;charset=utf-8');
      UI.toast('Descargando la versión base (perfil vacío).');
    });
  }
})();
