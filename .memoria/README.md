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

## Mantenerlas al día — no hay dos copias

Copiar los archivos a mano deja dos copias que se desincronizan: la lección nueva se escribe
en la del perfil de usuario, nadie se acuerda de traerla al repo, y la versionada envejece.

Por eso **esta carpeta ES la memoria viva**. La carpeta de memoria de Claude no es una
carpeta: es un *junction* de Windows que apunta acá. Cada lección nueva nace adentro del repo
y se commitea con el resto del trabajo.

Para rehacerlo en una máquina nueva, en lugar del `Copy-Item` de arriba (no requiere permisos
de administrador — un junction de directorio no los pide, un symlink sí):

```powershell
$slug = (Get-Location).Path -replace '[:\\ ]','-'
$dest = "$env:USERPROFILE\.claude\projects\$slug\memory"
if (Test-Path $dest) { Move-Item $dest "$dest.bak" }
cmd /c mklink /J "$dest" "$((Get-Location).Path)\.memoria"
```

Verificar que quedó bien: crear un archivo cualquiera dentro de la carpeta de memoria de
Claude y comprobar que aparece acá.

Si el junction se rompe (se borra la carpeta, se clona el repo en otro lado), Claude vuelve a
escribir en una carpeta común y las lecciones nuevas dejan de llegar al repo **sin avisar**.
Vale la pena mirarlo de vez en cuando: `Get-Item $dest | Select-Object LinkType, Target`.

---

## Qué no se guarda acá

Nada con datos de familias, alumnos ni credenciales: **este repo es público**.
`project_state.md`, que vivía en la memoria vieja, quedó afuera a propósito — tenía una
contraseña en texto plano y describía una arquitectura que ya no existe.
