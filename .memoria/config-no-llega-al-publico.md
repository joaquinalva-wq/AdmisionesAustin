---
name: config-no-llega-al-publico
description: El formulario publico no lee la config de la nube; lo que el panel configura solo viaja por el Apps Script
metadata:
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-11-25T18:37:16.815Z
---

El formulario de las familias nunca ve `DB.config` de la nube: `syncFromCloud()` se
llama en un unico lugar, dentro del handler de login con Google. Un visitante anonimo
cae a los valores escritos a mano en el HTML.

**Por que:** nadie lo noto durante meses porque Laura prueba el formulario desde su
propio navegador, donde su `localStorage` ya tiene la config. Desde afuera, no.

**Como aplicar:** si algo que se configura en el panel tiene que verlo una familia,
no alcanza con `saveDB()` — hay que publicarlo por el Apps Script. Hoy viajan asi los
bloqueos (`get/setBloqueo`), la disponibilidad (`get/setDisponibilidad`, hoja
"Disponibilidad", 2026-10-22) y las plantillas de mail + los links que interpolan
(`get/setPlantillas`, hoja "Plantillas", 2026-11-25). Antes de prometer en la UI que
un cambio "ya se refleja en el formulario", verificar que exista ese canal.

Lo mismo valia para `DB.emails`: una familia que reagendaba recibia el texto por
defecto del codigo aunque el staff hubiera editado la plantilla meses antes (caso
Alonso, 2026-11-25). El patron de publicacion es siempre el mismo — el panel
reescribe la hoja entera al guardar, el publico la lee y la cachea en localStorage,
y si no llega cae al default. La hoja es canal de publicacion, nunca fuente de
verdad: con `_authUser` nunca se pisa `DB.emails`.

Ver [[apps-script-deploy-caminoB]] — cualquier accion nueva de la API necesita
redeploy como version nueva.
