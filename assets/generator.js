/* ==========================================================================
   HiringRoom AutoFill — generador
   Funciones puras (sin DOM) para construir el userscript, el bookmarklet,
   la extensión ZIP y el perfil normalizado.

   Se carga en el navegador como window.HRGen y también se puede evaluar en
   Node para tests (ver tools/test.mjs).
   ========================================================================== */

(function (root) {
  'use strict';

  var MARKER = '__HR_PROFILE__';

  var MONTHS = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  var MATCHES = [
    'https://hiringroom.com/jobs/get_vacancy/*/candidates/new*',
    'https://*.hiringroom.com/jobs/get_vacancy/*/candidates/new*',
    'https://hiringroom.com/jobs/microsite/*/new*',
    'https://*.hiringroom.com/jobs/microsite/*/new*',
  ];

  var DEFAULT_PROFILE = {
    personal: {
      firstname: '',
      lastname: '',
      email: '',
      emailConfirm: '',
      dni: '',
      phone: '',
      phone2: '',
      docType: 'Documento de identidad',
      phoneType: 'Celular/Móvil',
      permanent_address: '',
      gender: '',
      nationality: 'Argentina',
      birth: { day: '', month: '', year: '' },
      location: { country: 'Argentina', province: '', city: '' },
      highSchool: 'si',
      links: { linkedin: '', website: '', facebook: '', twitter: '' },
    },
    educations: [],
    languages: [],
    posts: [],
    desiredSalary: '',
    additionalMessage: '',
    acceptTerms: true,
  };

  // Datos 100% ficticios, solo para probar el configurador sin cargar nada real.
  var EXAMPLE_PROFILE = {
    personal: {
      firstname: 'Ana',
      lastname: 'Gómez',
      email: 'ana.gomez@example.com',
      emailConfirm: 'ana.gomez@example.com',
      dni: '30123456',
      phone: '1123456789',
      phone2: '',
      docType: 'Documento de identidad',
      phoneType: 'Celular/Móvil',
      permanent_address: 'Av. Corrientes 1234',
      gender: 'Femenino',
      nationality: 'Argentina',
      birth: { day: '14', month: 'Marzo', year: '1994' },
      location: {
        country: 'Argentina',
        province: 'Capital Federal',
        city: 'Capital Federal',
      },
      highSchool: 'si',
      links: {
        linkedin: 'https://www.linkedin.com/in/ana-gomez-ejemplo',
        website: '',
        facebook: '',
        twitter: '',
      },
    },
    educations: [
      {
        degree: 'Licenciatura en Administración',
        country: 'Argentina',
        institution: ['Universidad de Buenos Aires'],
        level: ['Universitario', 'Grado'],
        area: ['Adm. de Empresas', 'Administración', 'Administración y Gestión'],
        status: ['Graduado'],
        from: ['Marzo', '2013'],
        to: ['Diciembre', '2018'],
        current: false,
        description: '',
      },
    ],
    languages: [
      { language: ['Español'], written: ['Nativo'], oral: ['Nativo'] },
      { language: ['Inglés'], written: ['Intermedio'], oral: ['Intermedio'] },
    ],
    posts: [
      {
        job: 'Analista de Operaciones',
        company: 'Estudio Norte',
        country: 'Argentina',
        industry: ['Servicios', 'Servicios profesionales'],
        area: ['Administración y Finanzas', 'Operaciones'],
        subarea: ['Operaciones', 'Administración'],
        seniority: ['Semi-Senior'],
        from: ['Enero', '2019'],
        to: ['', ''],
        current: true,
        description:
          'Coordiné la operación diaria de un equipo de 6 personas, armé reportes de gestión y mejoré el circuito de facturación.',
      },
      {
        job: 'Asistente Administrativa',
        company: 'Grupo Sur',
        country: 'Argentina',
        industry: ['Servicios'],
        area: ['Administración y Finanzas'],
        subarea: ['Administración'],
        seniority: ['Junior'],
        from: ['Marzo', '2016'],
        to: ['Diciembre', '2018'],
        current: false,
        description:
          'Atención a proveedores, control de stock y carga de datos en el sistema de gestión.',
      },
    ],
    desiredSalary: '',
    additionalMessage:
      'Analista de operaciones con foco en procesos, reportes y mejora continua. Busco un rol donde pueda ordenar circuitos y acompañar el crecimiento del equipo.',
    acceptTerms: true,
  };

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function str(value) {
    return value == null ? '' : String(value).trim();
  }

  function list(value) {
    if (Array.isArray(value)) {
      return value.map(str).filter(Boolean);
    }
    if (typeof value === 'string') {
      return value
        .split(/\r?\n|;/)
        .map(str)
        .filter(Boolean);
    }
    return [];
  }

  function datePair(value) {
    if (Array.isArray(value)) return [str(value[0]), str(value[1])];
    return ['', ''];
  }

  function bool(value, fallback) {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 'si' || value === 'sí') return true;
    if (value === 'false' || value === 'no') return false;
    return fallback;
  }

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  /* ------------------------------------------------------------------ */
  /* Normalización del perfil                                            */
  /* ------------------------------------------------------------------ */

  function normalizeProfile(input) {
    var src = isObject(input) ? input : {};
    var personal = isObject(src.personal) ? src.personal : {};
    var links = isObject(personal.links) ? personal.links : {};
    var birth = isObject(personal.birth) ? personal.birth : {};
    var location = isObject(personal.location) ? personal.location : {};

    var email = str(personal.email);

    var profile = {
      personal: {
        firstname: str(personal.firstname),
        lastname: str(personal.lastname),
        email: email,
        emailConfirm: email,
        dni: str(personal.dni),
        phone: str(personal.phone),
        phone2: str(personal.phone2),
        docType: str(personal.docType) || 'Documento de identidad',
        phoneType: str(personal.phoneType) || 'Celular/Móvil',
        permanent_address: str(personal.permanent_address),
        gender: str(personal.gender),
        nationality: str(personal.nationality) || 'Argentina',
        birth: {
          day: str(birth.day),
          month: str(birth.month),
          year: str(birth.year),
        },
        location: {
          country: str(location.country) || 'Argentina',
          province: str(location.province),
          city: str(location.city),
        },
        highSchool: bool(personal.highSchool, true) ? 'si' : 'no',
        links: {
          linkedin: str(links.linkedin),
          website: str(links.website),
          facebook: str(links.facebook),
          twitter: str(links.twitter),
        },
      },
      educations: [],
      languages: [],
      posts: [],
      desiredSalary: str(src.desiredSalary).replace(/[^\d]/g, ''),
      additionalMessage: str(src.additionalMessage),
      acceptTerms: bool(src.acceptTerms, true),
    };

    (Array.isArray(src.educations) ? src.educations : []).forEach(function (item) {
      if (!isObject(item)) return;
      profile.educations.push({
        degree: str(item.degree),
        country: str(item.country) || 'Argentina',
        institution: list(item.institution),
        level: list(item.level),
        area: list(item.area),
        status: list(item.status),
        from: datePair(item.from),
        to: datePair(item.to),
        current: !!item.current,
        description: str(item.description),
      });
    });

    (Array.isArray(src.languages) ? src.languages : []).forEach(function (item) {
      if (!isObject(item)) return;
      profile.languages.push({
        language: list(item.language),
        written: list(item.written),
        oral: list(item.oral),
      });
    });

    (Array.isArray(src.posts) ? src.posts : []).forEach(function (item) {
      if (!isObject(item)) return;
      profile.posts.push({
        job: str(item.job),
        company: str(item.company),
        country: str(item.country) || 'Argentina',
        industry: list(item.industry),
        area: list(item.area),
        subarea: list(item.subarea),
        seniority: list(item.seniority),
        from: datePair(item.from),
        to: datePair(item.to),
        current: !!item.current,
        description: str(item.description),
      });
    });

    return profile;
  }

  /* ------------------------------------------------------------------ */
  /* Validaciones (avisos, no bloquean la generación)                    */
  /* ------------------------------------------------------------------ */

  function validate(input) {
    var p = normalizeProfile(input);
    var warnings = [];

    if (!p.personal.firstname || !p.personal.lastname) {
      warnings.push('Faltan nombre o apellido: el formulario los va a pedir.');
    }
    if (!p.personal.email) {
      warnings.push('Falta el email. Sin email, el formulario no deja continuar.');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.personal.email)) {
      warnings.push('El email no parece válido. Revisalo.');
    }
    if (!p.personal.dni) {
      warnings.push('Falta el DNI. Es obligatorio en el paso 2.');
    }
    if (!p.personal.phone) {
      warnings.push('Falta el teléfono. Algunas ofertas lo piden para continuar.');
    }
    if (!p.personal.birth.day || !p.personal.birth.month || !p.personal.birth.year) {
      warnings.push('La fecha de nacimiento está incompleta.');
    }
    if (!p.personal.location.province || !p.personal.location.city) {
      warnings.push('Faltan provincia o ciudad en la ubicación.');
    }
    if (!p.educations.length) {
      warnings.push('No cargaste estudios: el script no va a tocar esa sección.');
    }
    if (!p.languages.length) {
      warnings.push('No cargaste idiomas: el script no va a tocar esa sección.');
    }
    if (!p.posts.length) {
      warnings.push('No cargaste experiencia: el script no va a tocar esa sección.');
    }
    if (!p.acceptTerms) {
      warnings.push('No aceptaste los términos: el script no va a marcar esa casilla.');
    }

    p.educations.forEach(function (item, index) {
      if (!item.degree) warnings.push('Educación ' + (index + 1) + ': falta el título.');
      if (!item.current && (!item.to[0] || !item.to[1])) {
        warnings.push('Educación ' + (index + 1) + ': revisá la fecha de fin o marcá "actualmente".');
      }
    });

    p.posts.forEach(function (item, index) {
      if (!item.job) warnings.push('Experiencia ' + (index + 1) + ': falta el puesto.');
      if (!item.company) warnings.push('Experiencia ' + (index + 1) + ': falta la empresa.');
      if (!item.current && (!item.to[0] || !item.to[1])) {
        warnings.push('Experiencia ' + (index + 1) + ': revisá la fecha de fin o marcá "actualmente".');
      }
    });

    return warnings;
  }

  /* ------------------------------------------------------------------ */
  /* Generación del userscript                                           */
  /* ------------------------------------------------------------------ */

  function buildUserscript(input) {
    var template = root.HR_TEMPLATE;
    if (typeof template !== 'string' || !template) {
      throw new Error('No se cargó el template del userscript.');
    }
    if (template.indexOf(MARKER) === -1) {
      throw new Error('El template no tiene el marcador de perfil.');
    }
    var profile = normalizeProfile(input);
    var json = JSON.stringify(profile, null, 2);
    return template.replace(MARKER, json);
  }

  // Quita comentarios de línea, indentación y líneas vacías.
  // No toca el contenido interno de strings/templates más que el espacio
  // leading de cada línea (el único template multilínea es la hoja de estilos
  // del panel, donde el espacio no es significativo).
  function compact(code) {
    return code
      .split(/\r?\n/)
      .map(function (line) {
        return line.replace(/^[\t ]+/, '').replace(/[\t ]+$/, '');
      })
      .filter(function (line) {
        return line.length && line.indexOf('//') !== 0;
      })
      .join('\n');
  }

  function buildBookmarklet(input) {
    var code = compact(buildUserscript(input));
    // Envuelto en una IIFE: si se ejecuta dos veces en la misma pestaña, los
    // `const` de nivel superior no chocan con la ejecución anterior.
    var wrapped = '(function(){\n' + code + '\n})();';
    var href = 'javascript:' + encodeURIComponent(wrapped);
    return { href: href, code: wrapped, size: href.length };
  }

  /* ------------------------------------------------------------------ */
  /* Extensión de Chrome (MV3)                                           */
  /* ------------------------------------------------------------------ */

  var EXTENSION_README = [
    'HiringRoom AutoFill — extensión para Chrome / Edge',
    '',
    'Qué hace: completa el formulario de postulación de HiringRoom con los',
    'datos que configuraste. NO envía la postulación, NO sube el CV y NO',
    'manda datos a ningún servidor.',
    '',
    'Instalación',
    '1. Descomprimí este ZIP en una carpeta que no vayas a borrar.',
    '2. Abrí chrome://extensions (o edge://extensions).',
    '3. Activá "Modo de desarrollador" (arriba a la derecha).',
    '4. Click en "Cargar descomprimida" y elegí la carpeta.',
    '5. Abrí una postulación de HiringRoom. El panel aparece arriba a la derecha.',
    '',
    'Importante',
    '- El archivo content.js contiene TUS datos personales. No lo compartas.',
    '- Chrome puede mostrar un aviso por usar una extensión en modo desarrollador.',
    '- Si actualizás tus datos en el configurador, descargá el ZIP de nuevo y',
    '  reemplazá la carpeta (o recargá la extensión desde chrome://extensions).',
    '- Esta extensión solo pide permiso para las URLs de HiringRoom.',
    '',
    'Versión: ' + (root.HR_TEMPLATE_VERSION || '1.3.0'),
    'Generado desde la página HiringRoom AutoFill.',
  ].join('\n');

  function base64ToBytes(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function buildExtensionFiles(input, icons) {
    var script = buildUserscript(input);
    var version = root.HR_TEMPLATE_VERSION || '1.3.0';
    var iconSet = icons || root.HR_ICONS || {};

    var manifest = {
      manifest_version: 3,
      name: 'HiringRoom AutoFill',
      version: version,
      description:
        'Completa el formulario de postulación de HiringRoom con tus datos. No envía la postulación.',
      content_scripts: [
        {
          matches: MATCHES.slice(),
          js: ['content.js'],
          run_at: 'document_idle',
        },
      ],
    };

    if (iconSet['icon48.png'] && iconSet['icon128.png']) {
      manifest.icons = {
        48: 'icons/icon48.png',
        128: 'icons/icon128.png',
      };
    }

    var files = [
      { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
      { name: 'content.js', data: script },
      { name: 'LEEME.txt', data: EXTENSION_README },
    ];

    if (iconSet['icon48.png']) {
      files.push({ name: 'icons/icon48.png', data: base64ToBytes(iconSet['icon48.png']) });
    }
    if (iconSet['icon128.png']) {
      files.push({ name: 'icons/icon128.png', data: base64ToBytes(iconSet['icon128.png']) });
    }

    return files;
  }

  /* ------------------------------------------------------------------ */
  /* ZIP (store, sin compresión)                                         */
  /* ------------------------------------------------------------------ */

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    return new TextEncoder().encode(String(data));
  }

  function concatBytes(parts) {
    var total = parts.reduce(function (sum, part) {
      return sum + part.length;
    }, 0);
    var out = new Uint8Array(total);
    var offset = 0;
    parts.forEach(function (part) {
      out.set(part, offset);
      offset += part.length;
    });
    return out;
  }

  function zip(files) {
    var encoder = new TextEncoder();
    var locals = [];
    var centrals = [];
    var offset = 0;

    files.forEach(function (file) {
      var name = encoder.encode(file.name);
      var data = toBytes(file.data);
      var crc = crc32(data);

      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // versión necesaria
      lv.setUint16(6, 0x0800, true); // nombres UTF-8
      lv.setUint16(8, 0, true); // store
      lv.setUint16(10, 0, true); // hora
      lv.setUint16(12, 0x21, true); // fecha: 1980-01-01
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);

      var central = new Uint8Array(46 + name.length);
      var cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); // versión que lo creó
      cv.setUint16(6, 20, true); // versión necesaria
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true); // extra
      cv.setUint16(32, 0, true); // comentario
      cv.setUint16(34, 0, true); // disco
      cv.setUint16(36, 0, true); // atributos internos
      cv.setUint32(38, 0, true); // atributos externos
      cv.setUint32(42, offset, true);
      central.set(name, 46);

      locals.push(local, data);
      centrals.push(central);
      offset += local.length + data.length;
    });

    var centralBytes = concatBytes(centrals);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralBytes.length, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([concatBytes(locals), centralBytes, end], {
      type: 'application/zip',
    });
  }

  /* ------------------------------------------------------------------ */

  root.HRGen = {
    VERSION: root.HR_TEMPLATE_VERSION || '1.3.0',
    MARKER: MARKER,
    MONTHS: MONTHS,
    MATCHES: MATCHES,
    DEFAULT_PROFILE: DEFAULT_PROFILE,
    EXAMPLE_PROFILE: EXAMPLE_PROFILE,
    clone: clone,
    normalizeProfile: normalizeProfile,
    validate: validate,
    buildUserscript: buildUserscript,
    buildBookmarklet: buildBookmarklet,
    compact: compact,
    buildExtensionFiles: buildExtensionFiles,
    zip: zip,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
