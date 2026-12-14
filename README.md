# HiringRoom AutoFill

[![Demo en vivo](https://img.shields.io/badge/demo-hiringroom--autofill.vercel.app-d8f238?style=flat&labelColor=191712)](https://hiringroom-autofill.vercel.app)
[![Versión](https://img.shields.io/badge/versi%C3%B3n-1.3.0-191712)](assets/version.js)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-191712)](LICENSE)
[![Sin dependencias](https://img.shields.io/badge/dependencias-0-191712)](#estructura-del-proyecto)

Herramienta **open source** y **100% client-side** (HTML + CSS + JS, sin servidores ni cuentas) para armar tu perfil laboral una sola vez y generar tu propio script de autocompletado para formularios de **HiringRoom**.

> **Usalo ahora:** https://hiringroom-autofill.vercel.app · **Configurador:** https://hiringroom-autofill.vercel.app/configurador.html · **Forkeá el repo:** https://github.com/javiermedinaj/hiringroom-autofill/fork

---

## Vista previa

| 01 · Configurar y arrastrar marcador | 02 · Rellenar en HiringRoom (sin enviar) |
| :---: | :---: |
| ![Configurador y bookmarklet](assets/demo-setup-poster.jpg) | ![Panel HiringRoom AutoFill en acción](assets/demo-poster.jpg) |
| [Ver video demo (00:14)](https://hiringroom-autofill.vercel.app/assets/demo-setup.mp4) | [Ver video demo (00:18)](https://hiringroom-autofill.vercel.app/assets/demo.mp4) |

---

## Qué hace y qué no hace

| Hace | No hace |
| :--- | :--- |
| Completa **datos personales** (`#step2`) y navega automáticamente a `#step3`. | **No envía** la postulación: el clic en *"Enviar postulación"* siempre es tuyo. |
| Crea y rellena tarjetas de **educación, idiomas y experiencia laboral**. | **No sube tu CV ni tu foto** (los navegadores bloquean el acceso automático a archivos). |
| Selecciona opciones en desplegables **por texto** probando alternativas en orden. | **No resuelve captchas** ni pide contraseñas. |
| Carga redes sociales, mensaje adicional y muestra un **log detallado** (ok / avisos / errores). | **No manda datos a ningún servidor** ni automatiza envíos masivos. |

---

## Cómo usarlo

1. Entrá a **[hiringroom-autofill.vercel.app/configurador.html](https://hiringroom-autofill.vercel.app/configurador.html)** y cargá tu perfil (podés exportar/importar tu `profile.json`).
2. Hacé clic en **Generar script** y elegí una de las 3 formas de instalación:

| Opción | Ideal para | Cómo se activa |
| :--- | :--- | :--- |
| **Tampermonkey** *(recomendado)* | Uso frecuente en Chrome, Edge o Firefox | Automático al abrir una postulación |
| **Bookmarklet** | Probar rápido sin instalar extensiones | Arrastrás el botón a la barra de marcadores y hacés clic en la oferta |
| **Extensión propia (`.zip`)** | Chrome / Edge sin depender de Tampermonkey | Automático (cargada en modo desarrollador, solo con permiso en HiringRoom) |

3. Abrí cualquier oferta en HiringRoom, adjuntá tu CV, hacé clic en **`3 · Rellenar formulario`**, revisá el log y enviá vos.

---

## Privacidad

- **0 servidores propios, 0 analytics, 0 cookies de terceros.**
- Tu perfil se guarda únicamente en el `localStorage` de tu navegador y se inyecta localmente en el archivo que generás.
- **Importante:** el `.user.js`, el `.zip` y el `profile.json` generados contienen tus datos personales (nombre, email, DNI, teléfono). **No los compartas ni los subas a repositorios públicos.**

---

## Estructura del proyecto

```text
.
├── index.html                  # Landing: alcance, demos en video, instalación y FAQ
├── configurador.html           # Configurador por pasos + generación de salidas
├── script.html                 # Visor del código base sin datos personales
├── src/
│   └── userscript.template.js  # Userscript saneado con el marcador __HR_PROFILE__
├── assets/
│   ├── generator.js            # Lógica pura: normalización, userscript, bookmarklet y ZIP MV3
│   ├── configurador.js         # UI del configurador y persistencia en localStorage
│   ├── app.js                  # Navegación, demo interactiva y selector de videos
│   ├── styles.css              # Sistema visual completo
│   ├── demo-setup.mp4          # Video demo: configurador + arrastre de bookmarklet
│   └── demo.mp4                # Video demo: ejecución real en HiringRoom
└── tools/
    ├── serve.mjs               # Servidor estático local (sin dependencias)
    ├── test.mjs                # Suite de 22 verificaciones automatizadas
    ├── build.mjs               # Empaqueta template, versión e íconos en assets/
    └── make-template.mjs       # Sanea un userscript local reemplazando PROFILE
```

---

## Desarrollo local y tests

Requiere **Node.js 18+** (no requiere `npm install`):

```powershell
# Levantar servidor local en http://127.0.0.1:4173
node tools/serve.mjs

# Correr los 22 tests (compilación del script, bookmarklet y ZIP MV3)
node tools/test.mjs

# Regenerar assets derivados después de editar src/userscript.template.js
node tools/build.mjs
```

---

## Desplegar tu propio fork

1. Hacé un **[fork](https://github.com/javiermedinaj/hiringroom-autofill/fork)** de este repositorio.
2. Importalo en **Vercel**, **Netlify** o **Cloudflare Pages** con raíz `/` y **sin comando de build** (es un sitio 100% estático).

---

## Contribuir

1. Hacé un [fork](https://github.com/javiermedinaj/hiringroom-autofill/fork) y creá una rama: `git checkout -b mi-mejora`.
2. Corré `node tools/test.mjs` antes de hacer commit.
3. Abrí un pull request. **Nunca** subas `profile.json`, `.user.js` generados ni capturas con datos reales.

Si HiringRoom cambia algún selector o desplegable, abrí un [issue](https://github.com/javiermedinaj/hiringroom-autofill/issues) pegando el log del panel (sin datos personales).

---

## Licencia y créditos

Distribuido bajo licencia [MIT](LICENSE).  
Creado por [Javier Medina](https://javiermedina.tech). Este proyecto **no está afiliado a HiringRoom**.
