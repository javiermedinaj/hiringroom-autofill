# HiringRoom AutoFill — sitio

[![Código abierto](https://img.shields.io/badge/c%C3%B3digo-abierto-191712?logo=github)](https://github.com/javiermedinaj/hiringroom-autofill)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-191712)](LICENSE)

> **Demo:** https://hiringroom-autofill.vercel.app ·
> **Forkeá el proyecto:** https://github.com/javiermedinaj/hiringroom-autofill/fork

Sitio estático (HTML + CSS + JS, sin dependencias) que explica y configura el
userscript **HiringRoom AutoFill**. Está pensado para que cualquier persona
arme su propio perfil, genere su copia del script y la instale sin tocar código.

- `index.html` — landing: qué es, qué hace, cómo instalarlo, guía y preguntas.
- `configurador.html` — formulario por pasos + salida (script, bookmarklet, ZIP, JSON).
- `script.html` — código base sin datos personales.
- `assets/` — estilos, JS y assets generados.
- `src/userscript.template.js` — copia **sin datos** del userscript, con el marcador
  `__HR_PROFILE__` donde va el perfil de cada persona.
- `tools/` — build, tests y servidor local.

> El userscript original del repo (`../autohiringv2.js`) **no se modifica**.
> El sitio trabaja sobre una copia saneada.

## Ver el sitio

Con doble clic en `index.html` funciona, pero para probar portapapeles y
`localStorage` conviene servirlo por HTTP:

```powershell
node tools/serve.mjs          # http://127.0.0.1:4173
# o
PORT=8080 node tools/serve.mjs
```

No hay backend ni build en runtime: son archivos estáticos.

## Tests

```powershell
node tools/test.mjs
```

Verifica que el userscript generado compile, que solo cambie el bloque
`PROFILE`, que el bookmarklet se pueda decodificar y que el ZIP de la extensión
tenga el manifest MV3, el `content.js` y los íconos.

## Actualizar el template cuando cambie el userscript

1. Actualizá `../autohiringv2.js` (o el archivo que uses como fuente).
2. Regenerá el template:

   ```powershell
   node tools/make-template.mjs
   ```

   El script reemplaza **solo** el bloque `PROFILE` por `__HR_PROFILE__` y escribe
   `src/userscript.template.js`. Si el userscript cambió de formato y no encuentra
   los marcadores, hay que ajustar `make-template.mjs`.

3. Verificá que no queden datos personales (reemplazá los valores por tu nombre,
   email, DNI, teléfono y dirección reales; no los subas al repo):

   ```powershell
   Select-String -Path src\userscript.template.js -Pattern "TU_EMAIL|TU_DNI|TU_TELEFONO|TU_DIRECCION"
   ```

   El template debe tener el perfil vacío. Si tu script tiene datos fuera de
   `PROFILE`, sanealos antes de publicar.

4. Rebuild de los assets:

   ```powershell
   node tools/build.mjs
   ```

## Publicar

Está publicado en Vercel, conectado a este repo: cada push a `main` despliega solo.
Para tu fork, importalo en Vercel (sin build, raíz `/`) o subí **el contenido de esta carpeta** a GitHub Pages, Netlify o
cualquier hosting estático. `index.html` tiene que quedar en la raíz pública.

No hace falta ejecutar el build en el host: `assets/` ya viene generado. Si
preferís que el build corra en CI, agregá `node tools/build.mjs` antes de publicar.

**No publiques** archivos con datos personales de nadie: `profile.json`,
`.user.js` generados, ZIP de extensiones ni capturas con datos reales. El único
template publicable es `src/userscript.template.js` (perfil vacío).

## Privacidad

- No hay backend, analytics ni cookies.
- El perfil se guarda en `localStorage` del navegador.
- El script generado, el bookmarklet y el ZIP llevan los datos adentro: si se
  comparten, se comparten los datos.
- Cuando la persona envía la postulación, HiringRoom recibe el formulario, como
  siempre. El script no envía nada por su cuenta.

## Limitaciones conocidas

- El script no sube el CV ni la foto (el navegador no lo permite).
- No resuelve captchas ni envía postulaciones.
- El bookmarklet es un enlace `javascript:` grande; algunos sitios con CSP
  estricta lo bloquean. Para uso diario conviene Tampermonkey o la extensión.
- La extensión se carga desempaquetada (modo desarrollador). No está publicada
  en la Chrome Web Store porque cada copia lleva datos personales distintos.

## Contribuir

1. Hacé un [fork](https://github.com/javiermedinaj/hiringroom-autofill/fork) del repo.
2. Creá una rama: `git checkout -b mi-mejora`.
3. Corré `node tools/test.mjs` antes de commitear.
4. Abrí un pull request. **Nunca** subas perfiles, `.user.js` generados ni
   capturas con datos reales.

Para reportar un selector roto de HiringRoom, abrí un
[issue](https://github.com/javiermedinaj/hiringroom-autofill/issues) con el log
del panel (sin datos personales).

## Créditos

Userscript y proyecto original: [Javier Medina](https://javiermedina.tech).
Este sitio no está afiliado a HiringRoom.
