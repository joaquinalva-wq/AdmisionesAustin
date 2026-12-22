---
name: staff-emails-doble-lugar
description: Habilitar a alguien en el panel requiere tocar STAFF_EMAILS en index.html Y las reglas de Firestore; solo el HTML no alcanza
metadata:
  type: project
---

`STAFF_EMAILS` en index.html **solo controla la interfaz**. La autorizacion real esta en las reglas de Firestore del proyecto `eoe-aebs`, que tienen su propia lista de mails.

Si se agrega un mail solo en el HTML, el sintoma es enganoso: la persona **entra al panel normalmente pero nada se guarda**. `fsSave()` recibe 403, la pildora de sync muestra "⚠ Sin conexion" y `procesarInbox()` devuelve 0 sin explicar por que. Parece que anda y no persiste.

Al habilitar a alguien, hacer los dos lados: index.html + Firebase Console → Firestore Database → Reglas → Publicar.

Ver [[datos-produccion-firestore]].
