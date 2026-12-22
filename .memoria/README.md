# Memoria del proyecto

Las lecciones acumuladas trabajando en este sistema: cada archivo es **un error que ya se
cometió una vez**, con el caso real que lo destapó, por qué pasó y cómo evitarlo.

No son documentación de la arquitectura — eso está en `CLAUDE.md`. Son las trampas que no
se ven leyendo el código.

`MEMORY.md` es el índice: una línea por lección. Es lo que conviene leer primero.

---

## Por qué están acá

Claude Code guarda su memoria **fuera del repo**, en el perfil del usuario de cada máquina:

```
%USERPROFILE%\.claude\projects\<slug-de-la-ruta-del-proyecto>\memory\
```

El `<slug>` sale de la ruta de la carpeta del proyecto, así que cambia de máquina en máquina.
Si la computadora se pierde, se pierden las lecciones: el sistema sigue andando, pero el
próximo que lo toque vuelve a pisar las mismas minas, de a una.

Por eso acá hay una copia versionada.

---

## Restaurar en una máquina nueva

Después de clonar el repo, copiar estos archivos a la carpeta de memoria de Claude.
Desde PowerShell, parado en la raíz del repo:

```powershell
$slug = (Get-Location).Path -replace '[:\\ ]','-'
$dest = "$env:USERPROFILE\.claude\projects\$slug\memory"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item .memoria\*.md $dest -Exclude README.md
```

El `$slug` es la ruta completa con `:`, `\` y espacios cambiados por `-`. En esta máquina
daba `C--Users-alvaj-OneDrive-Documents-Admisiones-AEBS`; si la carpeta queda en otro lado,
el nombre cambia solo.

Verificar que quedó bien: en una sesión nueva de Claude Code, las líneas de `MEMORY.md`
tienen que aparecer como contexto automático al arrancar.

Si el `<slug>` no coincide, abrir una sesión de Claude Code en la carpeta del proyecto y
pedirle que escriba una memoria cualquiera: crea la carpeta con el nombre correcto, y ahí
se copian los archivos a mano.

---

## Mantenerlas al día

La copia del repo y la copia viva se pueden desincronizar. Dos formas de evitarlo:

**A — Copiar a mano cada tanto.** Al cerrar una sesión en la que se agregó una lección,
copiarla también acá y commitearla.

**B — Que haya una sola copia** (recomendado). Reemplazar la carpeta de memoria de Claude
por un *junction* de Windows que apunte acá. No requiere permisos de administrador:

```powershell
$dest = "$env:USERPROFILE\.claude\projects\C--Users-alvaj-OneDrive-Documents-Admisiones-AEBS\memory"
Move-Item $dest "$dest.bak"
cmd /c mklink /J "$dest" "C:\Users\alvaj\OneDrive\Documents\Admisiones AEBS\.memoria"
```

Con eso, cada lección nueva que escriba Claude nace adentro del repo y se commitea con el
resto. Ajustar las dos rutas si la carpeta del proyecto quedó en otro lado.

---

## Qué no se guarda acá

Nada con datos de familias, alumnos ni credenciales: **este repo es público**.
`project_state.md`, que vivía en la memoria vieja, quedó afuera a propósito — tenía una
contraseña en texto plano y describía una arquitectura que ya no existe.
