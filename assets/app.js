/* ==========================================================================
   HiringRoom AutoFill — UI compartida
   Navegación, demo animada, copiar/descargar, toasts y reveals.
   ========================================================================== */

(function () {
  'use strict';

  var doc = document;

  function $(selector, root) {
    return (root || doc).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || doc).querySelectorAll(selector));
  }

  /* Versión ----------------------------------------------------------------- */

  var version =
    window.HR_VERSION || window.HR_TEMPLATE_VERSION || '1.3.0';

  $$('[data-version]').forEach(function (node) {
    node.textContent = version;
  });

  /* Toasts ------------------------------------------------------------------ */

  var toastNode = null;
  var toastTimer = null;

  function toast(message) {
    if (!toastNode) {
      toastNode = doc.createElement('div');
      toastNode.className = 'toast';
      toastNode.setAttribute('role', 'status');
      toastNode.setAttribute('aria-live', 'polite');
      doc.body.appendChild(toastNode);
    }
    toastNode.textContent = message;
    toastNode.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastNode.classList.remove('is-on');
    }, 2800);
  }

  /* Portapapeles ------------------------------------------------------------ */

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-2000px';
      area.style.left = '0';
      area.style.opacity = '0';
      doc.body.appendChild(area);
      area.focus();
      area.select();
      area.setSelectionRange(0, text.length);
      var ok = doc.execCommand('copy');
      area.remove();
      return ok;
    } catch (error) {
      return false;
    }
  }

  /* Descargas --------------------------------------------------------------- */

  function download(filename, data, type) {
    var blob;
    if (data instanceof Blob) {
      blob = data;
    } else if (data instanceof Uint8Array) {
      blob = new Blob([data], { type: type || 'application/octet-stream' });
    } else {
      blob = new Blob([String(data)], {
        type: type || 'text/plain;charset=utf-8',
      });
    }

    var url = URL.createObjectURL(blob);
    var anchor = doc.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    doc.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 4000);
  }

  /* Menú mobile ------------------------------------------------------------- */

  function initNav() {
    var toggle = $('.nav-toggle');
    var menu = $('#mobile-menu');
    if (!toggle || !menu) return;

    var label = toggle.querySelector('.sr-only');

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      if (label) label.textContent = open ? 'Cerrar menú' : 'Abrir menú';
    }

    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) setOpen(false);
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menu.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 920) setOpen(false);
    });
  }

  /* Demo del hero ----------------------------------------------------------- */

  function initDemo() {
    var demo = $('[data-demo]');
    if (!demo) return;

    var fields = $$('[data-demo-field]', demo);
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var started = false;

    function fillAll() {
      fields.forEach(function (field) {
        var value = field.querySelector('.demo-value');
        if (value) value.textContent = field.getAttribute('data-value') || '';
        field.classList.add('is-filled');
      });
    }

    function run() {
      if (started) return;
      started = true;

      fields.forEach(function (field, index) {
        setTimeout(function () {
          field.classList.add('is-active');
          var value = field.querySelector('.demo-value');
          if (value) value.textContent = field.getAttribute('data-value') || '';
          field.classList.add('is-filled');
          setTimeout(function () {
            field.classList.remove('is-active');
          }, 420);
        }, 420 + index * 520);
      });
    }

    if (reduce) {
      fillAll();
      return;
    }

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          if (
            entries.some(function (entry) {
              return entry.isIntersecting;
            })
          ) {
            observer.disconnect();
            run();
          }
        },
        { threshold: 0.3 }
      );
      observer.observe(demo);
    } else {
      run();
    }
  }

  /* Reveals suaves ---------------------------------------------------------- */

  function initReveal() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -6% 0px' }
    );

    var selector = [
      '.section-body > h2',
      '.section-body > .lede',
      '.how-step',
      '.install-opt',
      '.compare > div',
      '.guide-aside',
      '.final-inner > div',
      '.cfg-hero-grid > *',
    ].join(',');

    $$(selector).forEach(function (node, index) {
      if (node.getBoundingClientRect().top < window.innerHeight * 0.94) return;
      node.classList.add('reveal');
      node.style.setProperty('--delay', (index % 4) * 70 + 'ms');
      observer.observe(node);
    });
  }

  /* Videos demostrativos (tabs) -------------------------------------------- */

  function initDemoSwitcher() {
    var root = $('[data-demo-switcher]');
    if (!root) return;
    var player = $('[data-demo-player]', root);
    var caption = $('[data-demo-caption]', root);
    var tabs = $$('.demo-tab', root);
    if (!player || !tabs.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        if (tab.classList.contains('is-active')) return;
        tabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        var src = tab.getAttribute('data-src');
        var poster = tab.getAttribute('data-poster');
        var text = tab.getAttribute('data-caption');
        player.pause();
        if (poster) player.setAttribute('poster', poster);
        if (src) {
          var source = $('source', player);
          if (source) source.setAttribute('src', src);
          player.setAttribute('src', src);
          player.load();
        }
        if (caption && text) caption.textContent = text;
      });
    });
  }

  /* Init -------------------------------------------------------------------- */

  function init() {
    initNav();
    initDemo();
    initDemoSwitcher();
    initReveal();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.HRUI = {
    copy: copyText,
    download: download,
    toast: toast,
    version: version,
  };
})();
