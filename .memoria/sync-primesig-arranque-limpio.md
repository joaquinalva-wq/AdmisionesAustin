---
name: sync-primesig-arranque-limpio
description: Bug de sync que hacia que tarifas/plantillas volvieran a los defaults y pisaran la nube
metadata: 
  node_type: memory
  type: project
  originSessionId: 20a7f198-40b9-4c97-9946-c0674005d98e
  modified: 2026-09-08T13:00:37.410Z
---

Sintoma que reporto el equipo: editaban plantillas de mail o tarifas, guardaban, y "no
impactaba" — a la siguiente sesion volvia todo al valor inicial (los defaults del codigo) y
a la familia le llegaba el mail viejo. No dependia del usuario.

**Causa raiz:** el merge por registro usa una "foto inicial" (`_sig`, via `primeSig()`) para
detectar que cambio desde la ultima sincronizacion. `loadDB()` en index.html tenia una rama de
arranque limpio (navegador nuevo / localStorage vacio) que hacia `return` ANTES del `primeSig()`
del final. Sin esa foto, el primer `stampChanges()` (que corre dentro de `syncFromCloud()` al
loguear) tomaba TODOS los valores por defecto del codigo como ediciones recien hechas, les ponia
la hora actual, y en `mergeRemoto()` esos defaults con timestamp nuevo le ganaban a lo editado en
la nube. Peor: `syncFromCloud` despues re-subia esos defaults => pisaba la nube para todo el equipo.
Por eso postulantes (default `[]`, sin claves que estampar) nunca se rompio, pero tarifas, emails,
config, vacantes y ocupacion (defaults no vacios) si.

**Fix (commit 1782ee3):** llamar `primeSig()` tambien en la rama de arranque limpio de `loadDB()`,
antes del `return`. Verificado reproduciendo el ciclo real en el navegador con la nube stubbeada.

**Regla general:** cualquier `stampChanges()` debe correr con `_sig` ya primado al estado actual
de DB. Los tres callers (`fsSave`, `syncFromCloud`, `autoRefresh`) siguen el patron
`stampChanges -> mergeRemoto -> primeSig` y todos corren despues del `loadDB()` de arranque.
Si se agrega otro reset de DB a defaults en runtime, primear `_sig` inmediatamente despues.

Extra (commit c60f667): `saveTar()` ahora fuerza `triggerCloudSave()` inmediato como `saveEmail()`,
en vez de depender solo del guardado diferido de 2s. Ver [[respetar-ediciones-staff]].

Nota operativa: tras deployar el fix hay que guardar UNA vez las tarifas/plantillas correctas
para limpiar la nube que quedo ensuciada con defaults por los logins viejos.
