---
name: eliminar-padron-error-carga
description: "Boton Eliminar en el padron para corregir cargas por error (borra de verdad, no es baja)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-14T13:10:16.168Z
---

El padron (Ocupacion → Padron) solo ofrecia "Baja" (marca estado='baja' y deja el
alumno en la vista Bajas). No habia forma de borrar una fila cargada por error.

Caso que lo motivo (sep-2026): el equipo movio a los postulantes Tissone de 'postulados'
a 'nuevo' sin darse cuenta de que ya eran alumnos. Eso disparo `crearAlumnoPadron(p)`
(index.html:3140, NO gateado por flujoAdmisionCompleto, a diferencia del alta al EOE) y
los metio duplicados en el padron con idColegio 24 y 25 (correlativo de `proximoIdColegio`).

Fix (commit 206846d): nueva `eliminarAlumnoPadron(id)` + boton "Eliminar" (gris, chico) al
lado de "Baja" en cada fila activa. Hace `DB.padron.filter(...)` + saveDB. El borrado se
propaga solo: `stampChanges()` detecta por diff la fila que desaparecio y deja lapida en
`DB._del.padron`; `mergeRemoto` respeta la lapida y NO la resucita aunque la nube todavia
tenga la fila. Verificado en navegador con la nube stubbeada. No toca al postulante.

Matiz operativo: el registro postulante queda en estado 'nuevo' en Admisiones aunque se
borre la fila del padron; si molesta, revertir el estado o eliminar el postulante aparte.
Ver [[alta-eoe-flujo-completo]] y [[respetar-ediciones-staff]].
