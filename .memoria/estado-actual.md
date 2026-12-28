---
name: estado-actual
description: en que quedo el proyecto y que falta; leerlo primero al retomar, sobre todo desde otra computadora. Mantenerlo al dia
metadata:
  type: project
---

Las conversaciones de Claude no viajan entre computadoras: lo que haga falta para seguir va acá.

**Al 2026-12-28**
- Publicado y verificado en producción: página con el arreglo de los bloqueos y Apps Script
  `2026-12-28-v13-bloqueos` (proyecto "Autom Admisiones", ver [[apps-script-deploy-caminoB]]).
- Comprobado contra el script real: los días bloqueados no se ofrecen, si alguien intenta
  reservarlos se rechaza, y dos reservas simultáneas del mismo turno las gana una sola.
- Sin probar en producción: el envío completo de una postulación (crea ficha y manda mails);
  está probado con envíos simulados.

**Esperando respuesta de Admisiones**
- Los martes y jueves de enero de 2027 quedaron abiertos. ¿Es a propósito?
- El 31/12/2026 está bloqueado y tiene una entrevista a las 08:30: ¿se hace o se reprograma?
  La de las 09:30 de ese día parece de prueba.

**Mejoras anotadas, sin empezar**
- Botón "Reenviar datos al EOE".
- Revisar la plantilla "Recordatorio de entrevista" y completar los `(completar)` de
  "Citación de Matriculados".

**Why:** este repo es público, así que los pendientes con datos de familias o de seguridad están
en el repo privado `claude-config`, en `memory/projects.md`, sección "Admisiones Austin EBS".

**How to apply:** al cerrar una sesión, actualizar esta nota y pushear los dos repos.
