---
name: respetar-ediciones-staff
description: "Antes de tocar el sistema de admisiones, mirar y respetar lo que el staff editó en vivo (entrevistas, pipeline, plantillas de mail)"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-24T14:05:59.023Z
---

El staff (admisiones/administración) edita en producción desde el panel: sobre todo
**entrevistas, pipeline y plantillas de mail** (`DB.emails`). Antes de proponer o aplicar
cualquier cambio, revisar primero lo que ellas modificaron y dejarlo intacto — no
sobrescribir ni duplicar su información.

**Why:** Reportaron que modificaron plantillas de mail dentro del sistema y al volver a
entrar aparecían las viejas → sus ediciones se perdían. Perder o duplicar su trabajo rompe
la confianza en el sistema y les genera retrabajo.

**How to apply:** Cuidado con migraciones y merge que pisen `DB.emails` / registros
editados en vivo. Las migraciones que reemplazan plantillas (ej. `migCitadoConFecha`,
`migNoAsistioLink`) solo deben tocar la plantilla si sigue igual al texto viejo exacto;
nunca imponer mi versión sobre una editada. Verificar el flujo de persistencia/merge de
`DB.emails` antes de dar por bueno un cambio. Ver [[datos-produccion-firestore]].

**Ampliación (24/09/2026, corrección del usuario).** La regla no es sólo "no pisar": es
**partir del estado vivo del sistema, no del snapshot del repo**. El repo es la referencia
del código; el contenido (plantillas, tarifas, config, textos) es lo que el equipo dejó en
producción y suele estar más nuevo que el archivo. Antes de editar cualquier contenido que
el equipo administra desde el panel, pedirle al usuario el texto/valor actual tal como se ve
hoy en el sistema y trabajar sobre eso. Si no lo tengo, decirlo y no escribir el bloque a
ciegas. Motivo del usuario: "para que no tengan que rehacer un cambio".
