---
name: aviso-administracion-postulado
description: "El mail a Administracion sale al pasar a Postulado (antes salia en matriculado, un paso tarde)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-14T20:53:30.175Z
---

Administración cobra la matrícula: tiene que enterarse cuando el caso llega a POSTULADO, no
a matriculado (a matriculado se llega justamente DESPUÉS de que la familia pagó). Commit 7bca6dd
movió el disparo a los cuatro caminos que llevan a postulado — `changeE`, `confirmarDG`,
`checkPendienteDG` (vencimiento de las 48hs) y la rama aprobar de `pollDGDecisiones` — todos
via `avisarAdministracionPostulado(p)`, idempotente por `p.admMailPostulado`.

La plantilla sigue llamándose `admin_matriculado` (la clave no se renombró para no perder lo
que el equipo tenga guardado en la nube); cambió el texto y el label de la UI.
`migAdminPostulado()` reemplaza el cuerpo viejo solo si nadie lo tocó.
Ver [[respetar-ediciones-staff]] y [[dg-mail-loop-reenvio]].
