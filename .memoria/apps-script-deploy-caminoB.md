---
name: apps-script-deploy-caminob
description: Gotchas al desplegar el Apps Script (camino B DG) y verificarlo en vivo
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-07T14:54:11.650Z
---

Camino B = botones Aprobar/Rechazar en el mail a las DGs. Apps Script (`doGet ?dg=1`)
valida un token HMAC (secreto `DG_SECRET` en Propiedades del script), escribe en la
colección Firestore `dg-decisiones/{id}` con create-if-not-exists (primera decisión gana),
y el panel (`pollDGDecisiones` en index.html) lo aplica: aprobar→postulado+mail equipo,
rechazar→no_queremos+mail familia.

Tropiezos reales de esta sesión (2026-09-07), en orden:
1. **UrlFetchApp necesita autorización aparte.** El script nunca había llamado servicios
   externos; correr `probarSistema` NO pide el permiso porque esa función no usa UrlFetch.
   Hay que correr una función que SÍ lo llame (agregué `autorizarCaminoB`) para que aparezca
   el consentimiento "Conectarse a un servicio externo".
2. **Las reglas de Firestore tardan en propagar.** Tras publicar `allow create: if true` en
   `dg-decisiones`, el create anónimo dio 403 por ~1 min hasta que propagó. No es error de código.
3. **Apps Script puede CREAR sin auth pero no LEER** `dg-decisiones` (read exige auth). Por eso
   no se puede leer la decisión previa en el 2º clic; el mensaje quedó genérico a propósito.
4. **Redeploy: elegir "Versión nueva".** Si en Administrar implementaciones no se cambia el
   desplegable a "Versión nueva", el /exec sigue sirviendo la versión vieja. Para verificar,
   bumpear `API_VERSION` y chequear con `?action=ping`.

Deploy de index.html = **GitHub Pages** (hay CNAME=admisionesaustin.com.ar + .nojekyll),
se publica solo al pushear a main. El /exec del Apps Script está hardcodeado como default en
index.html. Ids `ZZ-*` en dg-decisiones son de prueba, inofensivos. Ver [[respetar-ediciones-staff]].

**Cuál es el proyecto de Apps Script correcto (2026-12-28):** se llama **"Autom Admisiones"**, en la
cuenta de Admisiones. Es el que se publicó el 2026-09-07 y ahí mismo el `/exec` del sistema pasó a v5.
**"Prueba Admisiones"** (cuelga de una planilla "Copia de Formulario…") es una copia: publicar ahí no
cambia nada en el sistema. Entrar desde script.google.com → Mis proyectos, en ventana InPrivate con
sólo esa cuenta (con varias cuentas abiertas Google tira "No se puede abrir el archivo").
