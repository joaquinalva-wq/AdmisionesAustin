---
name: vacantes-proyeccion-ciclo
description: "Como se calcula la ocupacion proyectada: la proyeccion de una seccion es el ciclo siguiente de la seccion a la que pasa la cohorte"
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-23T21:10:13.427Z
---

Invariante del motor de vacantes (commit 7bc9ea8): **el proyectado de la sección S en el
ciclo C es, por construcción, `ocData(C+1)` de `cursoSiguiente(S)`** — no "la misma sección
con un descuento". Por eso "proy. de 3° A Prim 2026" y "hoy de 4° A Prim 2027" nunca pueden
discrepar: es el mismo número calculado por la misma función. `ocData(ciclo, _sinProy)` usa
esa segunda bandera sólo para cortar la recursión.

**Fuente única (posterior a 7bc9ea8):** `padronVista(ciclo).rows` devuelve las filas reales
del padrón **más** filas virtuales `_altaPipeline` por cada matriculado/nuevo de ese año que
todavía no tiene fila (`filasAltasPipeline(ciclo, ocupadas)`). Todo lo que cuenta ocupación
lee de ahí: `ocData`, Capacidad, Movimientos, Re-Matrícula, el CSV y **el traspaso**
(`calcularTraspaso` / `generarPadronDesdeRemat`). Si el traspaso lee `DB.padron` directo,
esos alumnos desaparecen al pasar de año aunque el sistema los venía contando.
`_altaCiclo` distingue "alta de este año" de una que viaja hacia adelante en la proyección.

Reglas que hay que respetar al tocar esto:
- `matriculado` **ocupa vacante igual que `nuevo`**: ya reservó el lugar. Ocupación y el
  traspaso tienen que contar lo mismo o las dos pantallas se contradicen.
- El reparto A/B de una alta sin sección se hace **contra las filas ya ubicadas en ese
  ciclo** (`seccionMenosPobladaDe(curso, conteo)`). Si la proyección repartía sobre un ciclo
  vacío y el traspaso sobre la cohorte ya avanzada, elegían divisiones distintas.
- Una ficha sin `anio` cargado vale por el ciclo activo, no por todos. Helper:
  `anioPostulante(p)`. Antes la condición `p.anio===ciclo||!p.anio` la contaba en 2026, 2027
  y 2028 a la vez.
- `vacantesDe(cursoPipeline, anio)` responde por el año para el que postula la familia y
  devuelve aparte `hoy` (el ciclo en curso). Siempre escribir el año en pantalla: el bug de
  fondo era mostrar un número sin decir de qué ciclo era.
- Colores en Ocupación: sólo rojo (sin lugar) o verde (hay lugar), `pctColor` / `vacColor`.

La familia **nunca** puede recibir dos mails: las acciones `reservarTurno` y `cancelarTurno`
del Apps Script mandan mail propio y por eso no se usan en ningún lado. Para el calendario van
`crearEventoEntrevista` / `cancelarEventoEntrevista` (sólo calendario) y el mail lo manda el
sistema con la plantilla que edita el equipo. Ver [[trayectoria-multianio-padron]].

`cancelarEventoEntrevista` quedó publicada el 17/09/2026 (`API_VERSION`
`2026-09-17-v7-cancelar-evento`; verificar con `?action=ping`). Busca el evento por
**fecha + hora del turno viejo**, no por la marca `AEBS[alumno]`: en la reagenda el panel pide
borrar el viejo y crear el nuevo casi al mismo tiempo sin esperar respuesta, y buscando por
alumno el borrado podía llegar tarde y llevarse el evento nuevo. Con motivo `reprogramado`
borra; con cualquier otro (incluido `reprogramar` = no asistió) renombra con prefijo, así queda
el registro y `crearEventoEntrevista` reusa ese mismo evento si la familia reagenda.

El registro de si el mail de no-asistió salió vive en `p.noAsistioMail` y se muestra en la
ficha con botón de reenvío: registrar el resultado es de una sola vez, pero el mail tiene que
poder reintentarse.

**Recordatorio de entrevista (23/09/2026).** Lo manda el panel desde el calendario con la
plantilla editable `recordatorio_entrevista`. El registro vive en `p.recordatorioMail` y
guarda el **slot** (`entFecha + entHora`): mientras la entrevista siga en ese turno la familia
no lo vuelve a recibir; si se reprograma, el slot cambia y el recordatorio se habilita solo.
Para que no fueran dos mails hubo que apagar `RECORDATORIO_AUTOMATICO` en el Apps Script
(`API_VERSION` `2026-09-23-v8-recordatorio-panel`): ese trigger de 8am mandaba un texto fijo
no editable, y sólo a quienes reservaban por el formulario público — el panel nunca escribe
turnos `reservado` porque usa `setBloqueo`.
