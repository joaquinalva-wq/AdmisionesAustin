# Arranque en una máquina nueva

Qué hacer el día 1 para poder seguir trabajando en este sistema desde otra computadora.
Pensado para Windows 11 + PowerShell, que es donde se viene trabajando.

El orden importa: cada paso termina con **cómo verificar que quedó bien**. Si un paso no
verifica, no seguir al siguiente — arrastra el problema.

**Qué viaja y qué no.** Conectar GitHub no alcanza: hay que clonar **dos** repos, éste y el de
configuración personal de Claude (paso 4). La cuenta de Claude no trae ni los archivos ni las
conversaciones anteriores; lo que hace falta para seguir está en `.memoria/estado-actual.md`.

**Antes de dejar una computadora**, pushear los dos repos: lo que no se pusheó, no existe en la otra.

---

## 0. Lo primero: qué es este repo

`AdmisionesAustin` es **el sistema entero**, en un solo archivo: `docs/index.html`.
Sin npm, sin build, sin servidor. Se edita, se commitea, GitHub Pages lo publica en
`admisionesaustin.com.ar`.

Lo que **no** está acá: los datos (Firestore), los mails y turnos (Google Apps Script),
las cuentas. Eso se explica en el paso 6 y en `CLAUDE.md`.

Repo: `joaquinalva-wq/AdmisionesAustin` · rama `main` · carpeta publicada `/docs`

---

## 1. Instalar

| Qué | Para qué | Dónde |
|---|---|---|
| **Git** | clonar, commitear, publicar | git-scm.com |
| **Node.js** (LTS) | toda cirugía sobre `index.html` y los tests | nodejs.org |
| **GitHub CLI** (`gh`) | autenticarse sin pelear con contraseñas | cli.github.com |
| **Claude Code** | la herramienta con la que se trabaja | claude.ai/code |

No hace falta Python (no se usa), ni Firebase CLI (las reglas se publican a mano desde la
consola), ni un editor en particular.

Verificar:

```powershell
git --version; node -v; gh --version
```

Las tres tienen que imprimir una versión. Node tiene que ser 18 o mayor
(en la máquina vieja andaba con v24).

---

## 2. Clonar el repo

Elegí una carpeta y cloná. **Recomendación: no dentro de OneDrive.** En la máquina vieja
el proyecto vivía en `OneDrive\Documents` y la sincronización traba el archivo justo cuando
se está escribiendo el `index.html`, que es grande. Una carpeta local tipo `C:\dev\` evita
todo eso.

```powershell
mkdir C:\dev -Force | Out-Null; cd C:\dev; git clone https://github.com/joaquinalva-wq/AdmisionesAustin.git; cd AdmisionesAustin
```

Verificar:

```powershell
git log --oneline -5; (Get-Item docs\index.html).Length
```

Tiene que mostrar los últimos commits y un tamaño de unos 870.000 bytes. Si dice 0 o unos
pocos KB, el clone quedó a medias.

---

## 3. Autenticarse en GitHub

El repo es de la cuenta **`joaquinalva-wq`**. Hay que entrar con esa, no con otra:
con la cuenta equivocada se puede clonar (el repo es público) pero el `push` rebota.

```powershell
gh auth login
```

Elegir: **GitHub.com** → **HTTPS** → **sí** autenticar Git con las credenciales de GitHub →
**Login with a web browser**. Da un código de 8 caracteres; se pega en el navegador.

Después, para que `git push` use esa credencial:

```powershell
gh auth setup-git
```

Y la identidad con la que se firman los commits (sin esto, el primer commit falla):

```powershell
git config --global user.name "Joaquin Alva"; git config --global user.email "TU-MAIL-DE-GITHUB"
```

Verificar:

```powershell
gh auth status
```

Tiene que decir `Logged in to github.com account joaquinalva-wq` y que es la cuenta activa.
Si aparecen varias cuentas, la que manda es la que dice *active*; se cambia con
`gh auth switch`.

---

## 4. Restaurar la configuración y la memoria de Claude

**Primero, la configuración personal** (preferencias, lecciones generales, comandos y skills).
Está en el repo **privado** `joaquinalva-wq/claude-config`, así que el paso 3 tiene que estar
hecho. En una computadora nueva, después de abrir Claude Code una vez:

```powershell
cd $env:USERPROFILE\.claude; git init; git remote add origin https://github.com/joaquinalva-wq/claude-config.git; git fetch origin; git checkout -f main
```

Verificar: `Test-Path $env:USERPROFILE\.claude\memory\lessons.md` tiene que decir `True`.
El detalle (plugins, conectores) está en el `README.md` de ese repo.

**Después, la memoria del proyecto.** Volver a la carpeta del repo (`cd C:\dev\AdmisionesAustin`).
Las lecciones acumuladas (`.memoria/`) guardan cada error que ya se cometió una vez. Claude
Code no las lee del repo: las busca en el perfil del usuario de la máquina. Hay que
enlazarlas una sola vez, **parado en la raíz del repo**:

```powershell
$slug = (Get-Location).Path -replace '[:\\ ]','-'; $dest = "$env:USERPROFILE\.claude\projects\$slug\memory"; if (Test-Path $dest) { Move-Item $dest "$dest.bak" }; New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null; cmd /c mklink /J "$dest" "$((Get-Location).Path)\.memoria"
```

Eso crea un *junction*: la carpeta de memoria de Claude **es** `.memoria/`. No hay dos
copias que se desincronicen, y cada lección nueva nace adentro del repo.
(No pide permisos de administrador. Un junction de directorio no los necesita.)

Verificar:

```powershell
$slug = (Get-Location).Path -replace '[:\\ ]','-'; Get-Item "$env:USERPROFILE\.claude\projects\$slug\memory" | Select-Object LinkType, Target
```

Tiene que decir `Junction` y apuntar a `...\AdmisionesAustin\.memoria`. La prueba real:
abrir una sesión de Claude Code en la carpeta y ver si las líneas de `MEMORY.md` aparecen
solas como contexto al arrancar.

El detalle completo, y qué hacer si el slug no coincide, está en
[`.memoria/README.md`](.memoria/README.md).

---

## 5. Probar que anda, sin tocar nada real

**Los tests** (no necesitan internet ni credenciales):

```powershell
node tests\test_fecha.js; node tests\test_bloqueos.js
```

Tienen que terminar en `37 ok · 0 fallas` y `44 ok · 0 fallas`.

**El sistema en el navegador**: dentro de Claude Code, `preview_start {name:"admisiones"}`
levanta el sitio en `localhost:5500` usando `.claude\launch.json`, que ya está versionado.
A mano es lo mismo que:

```powershell
npx serve -s docs -p 5500 --no-clipboard
```

Abre el portal público. Para entrar al panel sin login de Google, la receta está en
`CLAUDE.md` (sección *Cómo trabajar en este repo*).

⚠️ **El panel local lee y escribe Firestore de producción** apenas se entra con una cuenta
de Google del staff. Para mirar la interfaz, usar la receta de bypass, no el login real.

---

## 6. Lo que NO viaja con el repo

Esto es lo que hay que tener resuelto aparte. **Sin el primer punto, el sistema se puede
editar pero no administrar.**

| Qué | Para qué | Dueño |
|---|---|---|
| **Cuenta `@austinebs-ah.edu.ar`** | entrar al panel, y es dueña de casi todo lo de abajo | Workspace del colegio |
| **Google Apps Script** | mails, turnos, plantillas, tarifas. Proyecto **"Autom Admisiones"** (no "Prueba Admisiones") | la cuenta de Admisiones |
| **Firebase `eoe-aebs`** | los datos (`admisiones-db/v2`) y las reglas | esa cuenta |
| **Dominio `admisionesaustin.com.ar`** | DNS apuntando a GitHub Pages | registrador |
| **Cuenta `joaquinalva-wq`** | dueña del repo | personal |

El panel sólo abre con una cuenta que esté en `STAFF_EMAILS` **y** en `firestore.rules`
(las dos, ver *Trampas conocidas* en `CLAUDE.md`).

También quedan en la máquina vieja, y no están en ningún repo:

- Las conversaciones anteriores con Claude Code.
- `.claude/settings.local.json` — los permisos de *esa* computadora. No se versiona a
  propósito. En la máquina nueva se vuelven a conceder sobre la marcha.

---

## 7. El primer cambio, de punta a punta

```powershell
git add docs/index.html
git commit -m "fix(area): qué cambió"
git push origin main
```

GitHub Pages publica en ~1 minuto. Verificar **en producción**, no asumir:

```powershell
(Invoke-WebRequest https://admisionesaustin.com.ar/).Content -match "nombreDeLaFuncionNueva"
```

Si el cambio toca plantillas de mail, tarifas o disponibilidad, el push **no alcanza**:
alguien del staff tiene que entrar al panel con Google para que se publique a la nube y al
Apps Script. Está explicado en `CLAUDE.md` → *El patrón de publicación*.

---

## Checklist

- [ ] `git`, `node`, `gh` instalados y respondiendo
- [ ] Repo clonado fuera de OneDrive
- [ ] `gh auth status` dice `joaquinalva-wq`, activa
- [ ] `claude-config` restaurado en `~/.claude`
- [ ] Junction de `.memoria` verificado con `Get-Item`
- [ ] `node tests\test_fecha.js` → 37 ok, y `node tests\test_bloqueos.js` → 44 ok
- [ ] El sitio levanta en `localhost:5500`
- [ ] Acceso a la cuenta `@austinebs-ah.edu.ar` confirmado
- [ ] Un commit de prueba llegó a `admisionesaustin.com.ar`
