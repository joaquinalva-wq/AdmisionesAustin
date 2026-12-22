---
name: inbox-limite-tamano
description: Las reglas de postulaciones-inbox rechazan documentos grandes; para cargas masivas hay que partir en lotes de ~12 registros
metadata:
  type: project
---

Escribir en `postulaciones-inbox` (Firestore, proyecto `eoe-aebs`) falla con `403 PERMISSION_DENIED` si el documento es grande. Medido en ago-2026:

- 9 KB → OK
- 18 KB → OK
- **50 KB → 403**

No es un problema de permisos: el mismo token y la misma coleccion aceptan el documento chico. Hay un tope de tamano en las reglas.

Para cargas masivas, partir en lotes de ~12 postulantes (~12 KB). Un envio real del formulario publico llega como maximo con 4 hijos (~4 KB), asi que no afecta a las familias.

Ver [[datos-produccion-firestore]].
