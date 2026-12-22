---
name: trayectoria-multianio-padron
description: "Como funciona la trayectoria escolar por ciclo, que es estable (idColegio) y que cambia (id de fila)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-14T21:40:50.539Z
---

El padrón tiene **una fila por alumno por ciclo lectivo**. Lo que identifica al alumno a lo
largo de los años es `idColegio` (correlativo, nunca se reutiliza, watermark en
`DB.config.ultimoIdColegio`); el `id` de la fila cambia todos los años (`pa_gen_<ciclo>_<ts>_<i>`).

`generarPadronDesdeRemat(cicloNuevo)` es el traspaso anual: avanza el curso según
`SECTION_ADVANCE`, arrastra `idColegio`, `admisionId` y el descuento, deja afuera a los
egresados y a los marcados baja en re-matrícula, y suma las altas del pipeline
(`altasPipelineParaCiclo`). Mover de A a B (`ejecutarMoverSeccion`) edita la fila del ciclo y
el traspaso siguiente continúa por la B. Verificado en 3 ciclos seguidos.

**Vista Trayectorias** (commit 6dd6437, sub-pestaña de Ocupación): junta las filas de todos
los ciclos por `idColegio` — o por nombre si todavía no tiene ID, y lo avisa — y arma la línea
de tiempo con sección, estado, origen de la fila, descuento, decisión de re-matrícula y baja.
`trayectorias()`, `fichaTrayectoria(clave)`, `verTrayectoriaDeFila(filaId)`.

**Nunca buscar en `SECTION_ADVANCE` con el texto crudo.** Se busca por texto exacto y
`3º A Prim` (ordinal masculino) ≠ `3° A Prim` (símbolo de grado): el alumno se quedaba
repitiendo año en cada traspaso y no sumaba en la ocupación de su sección, sin error visible.
Usar siempre `cursoSiguiente(curso)` (devuelve null si egresa, undefined si no se reconoce) o
`cursoAvanzado(curso)`. `migNormalizarCursos()` corrige el dato guardado y corre sin bandera
de "ya hecho" porque puede volver a entrar torcido desde una importación.

`DB.reMatricula` se indexa `idFilaCicloAnterior + '_' + cicloNuevo` y `DB.descuentos` por id de
fila, así que las entradas de ciclos viejos quedan como basura inofensiva.
Ver [[eliminar-padron-error-carga]] y [[merge-conserva-identidad]].
