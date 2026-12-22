---
name: mail-areas-nuevo-alumno
description: Al pasar a Nuevo alumno sale un mail a catering/deportes/secretaria con ficha de datos no editable
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-14T20:53:23.781Z
---

Commit 7bca6dd. Al pasar a 'nuevo' (y solo si `flujoAdmisionCompleto`), `changeE` corre
`crearAlumnoPadron` PRIMERO — asigna el idColegio — y recién después `sincronizarConEOE(p)`
(alta en el EOE) y `avisarAreasNuevoAlumno(p)`, los tres independientes entre sí.

El aviso usa la plantilla editable `notif_nuevo_alumno` y le concatena `fichaNuevoAlumno(p)`:
nombre, apellido, mail, curso, año a ingresar e ID de colegio. Esa ficha NO se edita desde
Plantillas a propósito (las áreas cargan los datos en sus sistemas); en la vista de plantillas
se muestra como bloque punteado de solo lectura — `fichaNuevoAlumno(null)` devuelve la
versión de ejemplo. Destinatarios en la constante `MAIL_NUEVO_ALUMNO_TO`.

Idempotente por `p.notifAreasNuevo`. Ver [[alta-eoe-flujo-completo]] y [[respetar-ediciones-staff]].
