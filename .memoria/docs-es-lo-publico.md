---
name: docs-es-lo-publico
description: el sistema se edita en docs/index.html; GitHub Pages publica esa carpeta y todo lo que este adentro queda descargable desde el dominio
metadata:
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-10-05T15:29:15.959Z
---

En el repo de Admisiones, `docs/` es **la carpeta de lo publico**. GitHub Pages
publica desde ahi (Settings > Pages > Source: main `/docs`) y la sirve COMO si
fuera la raiz del dominio, asi que `docs/index.html` es
`admisionesaustin.com.ar/index.html`.

    docs/   index.html, logo-email.png, CNAME, .nojekyll      -> publico
    raiz/   firestore.rules, apps-script.gs, admiv1.html,
            Onboarding-Admisiones-Austin.html, firebase.json  -> no se sirve

**El sistema se edita en `docs/index.html`.** En la raiz no quedo ningun
index.html.

**Por que:** Pages publica TODOS los archivos trackeados de la carpeta que
sirve, y el `.nojekyll` desactiva el unico filtro que habia. Con la raiz como
Source, el dominio devolvia 200 en `/firestore.rules` (los 3 mails del staff
habilitado + toda la logica de permisos), `/apps-script.gs`, `/admiv1.html`,
`/firebase.json` y `/.gitignore`. Nunca hubo un secreto expuesto --DG_SECRET
vive en Script Properties-- pero era informacion que no tenia por que estar
disponible.

Y lo central: **poner el repo en privado NO arregla eso.** Pages publica el
sitio en internet aunque el repositorio sea privado; esos archivos seguirian
dando 200. Lo unico que lo arregla es que la carpeta servida contenga
unicamente lo publico.

**Como aplicar:**
- Archivo nuevo que deba verse en el dominio -> va en `docs/`.
- Cualquier otra cosa (reglas, Apps Script, notas, CSV, versiones viejas) -> va
  en la raiz, y conviene verificar con `curl -o /dev/null -w "%{http_code}"`
  que de 404.
- `firebase.json` usa `"public": "docs"`, asi que Firebase Hosting y Pages
  sirven exactamente lo mismo.
- Antes de dar por cerrado un cambio de hosting, verificar las dos listas: lo
  que DEBE servir en 200 y lo que DEBE dar 404.

Relacionado: [[verificar-donde-vive-un-sitio]].
