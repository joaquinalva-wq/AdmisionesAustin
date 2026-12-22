---
name: merge-conserva-identidad
description: mergeRemoto no puede reemplazar el objeto; media app guarda referencias vivas y la escritura se pierde
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-14T21:21:56.569Z
---

`mergeRemoto` (index.html) combina registro por registro. Cuando ganaba la versión de la
nube hacía `DB[coll][k] = rem[k]` — un objeto NUEVO. Pero medio sistema toma una referencia
viva (`const p = DB.postulantes.find(...)`) y escribe sobre ella más tarde, desde callbacks
asincrónicos: `enviarMailAdmin`, `marcarRecontacto`, `mandarCitacion`, `avisarAreasNuevoAlumno`,
`avisarAdministracionPostulado`, `pollEOEResults`, `pollDGDecisiones`. Si entre medio corrió
un `autoRefresh` (60s) o `cicloEOE` (30s), esa referencia quedaba huérfana y la escritura se
perdía sin error — incluidas las marcas de idempotencia tipo `p.notifAreasNuevo`, o sea que
el mail se volvía a mandar.

Fix (commit e661f87): helper `_fundir(destino, origen)` que vuelca los campos de la nube
sobre el objeto local sin cambiar su identidad (borra las claves que ya no están, copia el
resto). Regla general para este sistema: **nunca reemplazar objetos de `DB` en el merge,
siempre fundir**. Ver [[sync-primesig-arranque-limpio]] y [[dg-mail-loop-reenvio]].
