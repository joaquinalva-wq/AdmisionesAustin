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
    raiz/   firestore.rules, apps-script.gs, firebase.json,
            Onboarding-Admisiones-Austin.html                 -> no se sirve
                                                                 en el dominio
                                                                 (pero SI se ve
                                                                 en GitHub)

**El sistema se edita en `docs/index.html`.** En la raiz no quedo ningun
index.html.

**Por que:** Pages publica TODOS los archivos trackeados de la carpeta que
sirve, y el `.nojekyll` desactiva el unico filtro que habia. Con la raiz como
Source, el dominio devolvia 200 en `/firestore.rules` (los 3 mails del staff
habilitado + toda la logica de permisos), `/apps-script.gs`, `/admiv1.html`,
`/firebase.json` y `/.gitignore`.

**Y ahi SI hubo un secreto expuesto** (detectado y corregido el 22/12/2026):
`admiv1.html` era la version vieja del sistema, con login por mail+password, y
tenia la password del usuario de Admisiones escrita en claro tres veces
--incluida una precargada en el `value` del input-- junto al mail de la cuenta.
Cualquiera que pidiera `/admiv1.html` se llevaba la credencial servida. El
archivo se borro del repo, pero **sigue en el historial de git** y el repo es
publico: borrarlo de HEAD no lo saca de internet. Lo unico que cierra esto es
cambiar la password de esa cuenta.
(DG_SECRET nunca estuvo en el repo: vive en Script Properties.)

Y lo central, en dos planos:
- **Poner el repo en privado NO arregla el dominio.** Pages publica el sitio
  aunque el repositorio sea privado; esos archivos seguirian dando 200. Lo que
  lo arregla es que la carpeta servida contenga unicamente lo publico.
- **Mover un archivo a la raiz NO lo hace privado.** Lo saca del dominio, no de
  GitHub. En un repo publico, "fuera de `docs/`" significa "no descargable
  desde admisionesaustin.com.ar", nada mas. Un secreto no va en ningun archivo
  del repo, este donde este.

**Como aplicar:**
- Archivo nuevo que deba verse en el dominio -> va en `docs/`.
- Cualquier otra cosa (reglas, Apps Script, notas, CSV, versiones viejas) -> va
  en la raiz, y conviene verificar con `curl -o /dev/null -w "%{http_code}"`
  que de 404.
- `firebase.json` usa `"public": "docs"`, asi que Firebase Hosting y Pages
  sirven exactamente lo mismo.
- Antes de dar por cerrado un cambio de hosting, verificar las dos listas: lo
  que DEBE servir en 200 y lo que DEBE dar 404.
- Version vieja de un archivo que se quiere conservar: NO renombrarla y dejarla
  en el repo. Si tenia credenciales, queda expuesta igual. Vive en el historial
  de git, que para eso esta.
- Ante la sospecha de un secreto commiteado:
  `git grep -i <patron>` (arbol actual) y `git log --all -S"<patron>"`
  (historial). Si aparece en el historial, el archivo borrado no alcanza:
  hay que rotar la credencial.

Relacionado: [[verificar-donde-vive-un-sitio]].
