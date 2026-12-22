---
name: alta-eoe-flujo-completo
description: El alta a matriculados-pendientes del EOE solo debe dispararse con flujo completo
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-09T20:10:03.455Z
---

Admisiones da de alta en la coleccion Firestore `matriculados-pendientes` (proyecto eoe-aebs,
lo que el EOE ve como "Altas") via `sincronizarConEOE(p)`, disparado en `changeE()` cuando el
postulante pasa a estado **'nuevo'** (Nuevo alumno = ultimo paso del funnel). Es el UNICO
disparador real; el POST en `propagarEdicionEOE` esta gateado por `p.eoeMatDocId` (solo
actualiza un alta ya creada, no la crea).

Problema (sep-2026): `changeE` permite saltar a cualquier estado desde el desplegable, asi que
poner 'nuevo' directo metia en Altas a alumnos a mitad de flujo.

Fix (commit bc48967): guarda `flujoAdmisionCompleto(p)` = el historial `p.hist` registra un
paso por 'matriculado' (el ultimo gate antes de 'nuevo'). Si no lo cumple, pasar a 'nuevo'
cambia el estado pero NO envia el alta, y avisa por toast. Idempotente: upsert por `p.id`.

Decision del usuario: estado final que habilita el alta = 'nuevo' (no se movio); condicion =
haber pasado por el funnel (via historial), no el estado inmediato anterior ni un flag manual.
Matiz: un fast-track a 'nuevo' sin pasar por 'matriculado' no daria el alta hasta ponerlo en
Matriculado primero. Ver [[respetar-ediciones-staff]].
