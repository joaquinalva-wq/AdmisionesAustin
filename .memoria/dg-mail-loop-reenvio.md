---
name: dg-mail-loop-reenvio
description: "Por que el mail \"EOE aprobo — pendiente DG\" se reenviaba en loop a las DGs y como se corto"
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-09T17:26:04.930Z
---

Sintoma: las DGs recibieron el mismo aviso "EOE aprobó a X — pendiente confirmación DG"
decenas de veces (mismos 1-2 postulantes repetidos). Es el mail interno de camino B / EOE.

**Tres causas encadenadas** (todas en index.html, arregladas en commit b5be845):
1. `pollEOEResults` (corre cada 30s por sesion) detectaba aprobacion con
   `estado.includes('aprobado')`. Al cerrar el doc en admisiones-revision escribia
   `estado = 'Procesado — Aprobado'`, que TAMBIEN contiene 'aprobado' => re-matcheaba en
   cada vuelta. Fix: cortar si `doc.fields.procesadoEn` existe o el estado incluye 'procesado'.
2. `enviarMailDG(p)` no tenia guardian de idempotencia: cualquier re-entrada reenviaba.
   Fix: si `p.dgMailEnviado` return; si no, setear la marca + saveDB ANTES del envio async.
   La marca viaja con el postulante en la nube, asi que otro dispositivo tampoco reenvia.
3. El bug de sync viejo (ver [[sync-primesig-arranque-limpio]]) revertia el estado del
   postulante y realimentaba el ciclo. Ya arreglado aparte.

Supresion del backlog: `migDGNoReenviarBacklog()` marca `dgMailEnviado=true` en los
postulantes que YA estaban en pendiente_dg, para que el backlog viejo no avise; solo los
casos nuevos (sin la marca) disparan. La migracion espera a que la nube haya bajado
(`DB.postulantes.length`) antes de setear su flag, si no correria con el DB vacio del arranque.

Nota operativa: las pestañas del panel abiertas siguen con el codigo viejo hasta que se
recarguen (Ctrl+F5) — sin recargar, el loop puede continuar aunque el fix ya este deployado.
Deploy = push a main => GitHub Pages.
