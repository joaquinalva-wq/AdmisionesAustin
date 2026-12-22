---
name: verificar-donde-vive-un-sitio
description: "antes de deployar, verificar donde vive realmente el sitio destino; el nombre del proyecto Firebase no implica que su web.app sea la URL en uso"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-10-05T13:32:03.465Z
---

Antes de publicar en cualquier hosting, verificar **que sirve hoy esa URL** y
**desde donde se publica el sistema que creo que vive ahi**. Mirar el destino
antes de escribirle encima, igual que antes de borrar un archivo.

El caso: deployé Admisiones con un `firebase.json` sin clave `"site"`. El deploy
fue al sitio default del proyecto, `eoe-aebs.web.app`, y lo pisé con el panel de
Admisiones. Asumí que ese dominio era el sistema del EOE porque el proyecto
Firebase se llama `eoe-aebs`.

No lo era. El EOE vive en **Netlify** (`eoe-austin.netlify.app`, deploy
arrastrando el archivo a mano) y nunca uso Firebase Hosting: en ese proyecto
nadie habia publicado hosting jamas, `eoe-aebs.web.app` respondia "Site Not
Found". Encima afirmé que el EOE estaba caido tres dias y casi se les manda un
aviso de una caida que no existio.

**Por que:** el nombre del proyecto Firebase no dice nada sobre donde esta
desplegado el frontend. Un proyecto se usa solo por Firestore/Auth mientras el
hosting vive en otro lado. Y un `firebase.json` sin `"site"` apunta al default,
que puede ser un sitio de otro.

**Como aplicar:**
- Declarar siempre `"site"` en `firebase.json`. Sin eso el deploy va al default.
- Antes del primer deploy a un proyecto: `curl` la URL destino + revisar el
  historial de versiones. Si no hay versiones previas, nadie publicaba ahi.
- Para saber donde vive un sistema ajeno: buscar en SU repo/carpeta la seccion
  DEPLOY del contexto y los dominios hardcodeados en los ejemplos de plantillas
  (asi aparecio `netlify.app` en `index.html:7724`).
- No afirmar una caida sin verificar la URL real que usa el equipo.

Relacionado: [[reglas-endurecer-sin-ver-el-cliente]], el mismo error de fondo —
actuar sobre produccion sin leer antes como funciona de verdad.
