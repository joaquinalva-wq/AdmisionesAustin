---
name: bloqueos-no-llegaban-a-las-familias
description: los dias bloqueados se ofrecian igual porque un POST por dia sin candado se pisaban en la hoja, y el panel decia "bloqueado" sin leer la respuesta
metadata:
  type: project
---

Detectado el 2026-12-28: de un rango bloqueado en el panel, a la hoja `Bloqueos` del Apps Script
habian llegado sólo 2 días. `guardarBloqueo` mandaba un POST por día en simultáneo y el script
escribía en "última fila + 1" sin `LockService`: se pisaban. El panel ignoraba las respuestas y
siempre avisaba que había salido bien; volver a bloquear no reparaba nada, porque la dedupe local
cortaba antes de publicar.

**Why:** guardado en el panel y publicado a las familias son dos cosas distintas (ver
[[config-no-llega-al-publico]]); la segunda puede fallar sin que nadie se entere.

**How to apply:**
- Toda escritura a una hoja del script va dentro de `conCandado_`, y los lotes en un solo pedido.
- El panel reconcilia (`sincronizarBloqueos`: agrega lo que falta, borra sólo con lápida); nunca
  borra filas que no conoce, porque pueden ser de una familia que recién reservó.
- El formulario no ofrece horarios si no pudo leer turnos, bloqueos y disponibilidad en el momento,
  y toma el turno (`tomarTurno`) antes de registrar la postulación.
- `index.html` nuevo exige script `2026-12-28-v13-bloqueos` o posterior: publicar primero el script
  ([[apps-script-deploy-caminoB]]), después el push. Pruebas: `node tests/test_bloqueos.js`.
