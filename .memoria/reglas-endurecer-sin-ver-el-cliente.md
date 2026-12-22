---
name: reglas-endurecer-sin-ver-el-cliente
description: endurecer una regla de Firestore sin leer el codigo que escribe puede romper produccion; el caso fue un exists() dentro de una transaccion
metadata:
  node_type: memory
  type: feedback
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-10-02T16:28:53.979Z
---

Antes de agregarle una condicion a una regla de Firestore, pedir el codigo del
cliente que hace esa escritura. Sin eso, un endurecimiento que se lee impecable
puede denegar el 100% de las escrituras legitimas.

El caso: le agregue `exists(/.../solicitudes-publicas/$(solicitudId))` al `allow
update` de `entrevistas` para que un turno no pudiera reservarse con un
solicitudId inventado. El EOE mostro que `agendar.html` escribe la solicitud y
reserva el turno en una sola `runTransaction`. Las reglas de cada escritura se
evaluan contra el estado anterior al commit y **nunca ven las escrituras
pendientes del mismo batch o transaccion**: al evaluar el update, la solicitud
todavia no existe, el `exists()` da false y deniega siempre. Habria roto toda
reserva publica.

**Por que:** las reglas se leen como validacion de un documento aislado, pero se
evaluan por operacion contra la base ya commiteada. Un `exists()`/`get()` sobre
un documento que nace en la misma transaccion es invisible.

**Como aplicar:** ante cualquier `exists()` o `get()` nuevo en una regla,
preguntar quien escribe y si lo hace en batch o transaccion. Si la respuesta es
si, el chequeo no sirve y hay que buscar la garantia en otro lado (forma del
documento, atomicidad del commit, visibilidad posterior para el equipo).
Relacionado: [[trampa-map-campo-ausente]], el otro modo en que una condicion de
mas deniega sin decir por que.
