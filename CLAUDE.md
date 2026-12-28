# Admisiones Austin EBS — contexto del proyecto

Sistema de gestión de admisiones del colegio Austin EBS: portal público para familias,
formulario de postulación, agenda de entrevistas y panel interno del equipo de Admisiones.

Lo usan a diario personas no técnicas (Admisiones, Dirección General, Administración).
Un cambio que rompe el panel deja al equipo sin herramienta de trabajo en plena temporada
de postulaciones.

> **¿Máquina nueva?** Antes de leer esto, seguí `ARRANQUE.md`: instalación, clone,
> autenticación en GitHub y cómo restaurar la memoria del proyecto.

---

## Principios inamovibles

1. **Todo el sistema vive en un único archivo: `docs/index.html`** (~858 KB). Sin módulos,
   sin npm, sin build. Una sola página auto-contenida. No proponer dividirlo.
2. **No cambiar la estética.** Hay un design system establecido (colores, tipografías,
   componentes). Se respeta al pie de la letra salvo pedido explícito.
3. **Causa raíz, no parche.** Nada de `try/catch` que tapa el problema ni fixes temporales.
4. **Impacto mínimo.** Tocar sólo lo necesario. Cambio simple > cambio inteligente.
5. **Verificar antes de decir "listo".** Correr el código, leer el log, mostrar la salida real.
   Si algo falló o quedó sin hacer, decirlo.
6. **Respetar las ediciones del staff.** Las plantillas de mail, las entrevistas y la config
   los edita el equipo en vivo desde el panel. Antes de tocar algo, mirar qué hay en la nube:
   un default del código puede pisar lo que editaron.

---

## Dónde vive cada cosa

| Pieza | Dónde | Cómo se actualiza |
|---|---|---|
| **El sistema** | `docs/index.html` | `git push` → GitHub Pages (rama `main`, carpeta `/docs`) → `admisionesaustin.com.ar` (~1 min) |
| **Datos** (postulantes, padrón, entrevistas, plantillas, tarifas, config) | Firestore, proyecto `eoe-aebs`, colección `admisiones-db`, documento `v2` | Lo escribe el panel. **Nunca está en el repo.** |
| **Reglas de Firestore** | `firestore.rules` — fuente de verdad de los DOS sistemas (Admisiones y EOE) | Se publican **a mano** desde la consola de Firebase. Leer el encabezado del archivo antes de tocarlo: hay un acuerdo de aviso previo con el EOE. |
| **Mails + turnos del formulario público** | Google Apps Script, proyecto **"Autom Admisiones"** de la cuenta de Admisiones (`austinebs-ah.edu.ar`). "Prueba Admisiones" es una copia: publicar ahí no cambia nada | `apps-script.gs` en el repo es **copia de referencia**, no se deploya desde acá. Se pega en script.google.com y se publica como "versión nueva". |
| **Manual del staff** | `Manual del Sistema de Admisiones — Austin EBS.html` | Se abre local, no está publicado |
| **Logo de los mails** | `docs/logo-email.png` | Servido por Pages |

`docs/` es la carpeta de lo público: todo lo que está ahí lo sirve GitHub Pages a cualquiera.
Nada de datos de alumnos ahí (ni CSV del padrón — están en `.gitignore`).

---

## Arquitectura en una pantalla

```
FAMILIA (sin cuenta)                 STAFF (login Google)
   │                                      │
   ├─ docs/index.html #s-portal           ├─ #s-panel (14 vistas)
   │  formulario de postulación           │
   │        │                             ├─ syncFromCloud() → Firestore admisiones-db/v2
   │        ▼                             │   (SOLO corre dentro del login de Google)
   │  postulaciones-inbox ────────────────┤
   │  (Firestore, create abierto)         ├─ Apps Script: mails + turnos + plantillas
   │                                      │
   └─ Apps Script ← plantillas, tarifas,  └─ admisiones-revision / matriculados-pendientes
      bloqueos, disponibilidad                → frontera con el EOE
```

**El patrón de publicación** (plantillas, tarifas, bloqueos, disponibilidad): el panel
reescribe una hoja del Apps Script al guardar → la página pública la lee y la cachea en
localStorage → si no hay nada, cae al default del código.
La hoja es un **canal de publicación, nunca la fuente de verdad**.

Consecuencia que ya costó caro: `syncFromCloud()` sólo corre dentro del handler del login
de Google. **El navegador de una familia tiene los defaults del código**, no lo que el panel
tiene en la nube, salvo que algo lo publique por el Apps Script.

---

## Estados del pipeline

```js
['contactado','hermanos','citado','entrevistado','eoe_ingles','pendiente_dg',
 'postulado','matriculado','nuevo','lista de espera','rechazado_eoe','desiste','no_queremos']
```

Flujo normal: `contactado → citado → entrevistado → postulado → matriculado`.
Para Elementary/High School se intercala `eoe_ingles` (evaluación del EOE) y
`pendiente_dg` (decisión de Dirección General, con deadline de 48 h).

---

## Trampas conocidas

- **`STAFF_EMAILS` vive en DOS lugares**: `docs/index.html` (controla la interfaz) y
  `firestore.rules` (seguridad real). Habilitar a alguien sólo en el HTML lo deja entrar
  al panel pero sin poder guardar nada. Al sumar o quitar a alguien, los dos.
- **Fechas**: nunca comparar un `YYYY-MM-DD` contra un `toISOString()`. Argentina es UTC-3
  y el día se da vuelta a las 21:00 local. Usar el `today()` del archivo.
- **`postulaciones-inbox` tiene tope de tamaño** (50 000 caracteres por documento): las
  cargas masivas hay que partirlas en lotes de ~12 registros o dan 403.
- **`exists()` dentro de una transacción deniega siempre**: las reglas no ven las escrituras
  del mismo batch. Está documentado en `firestore.rules`, con el caso real que rompió.
- **El merge conserva la identidad del objeto**: reemplazar el objeto de un postulante
  huerfaniza las referencias vivas y pierde escrituras tardías. Mutar, no reasignar.
- **El padrón es multi-anual**: una fila por ciclo lectivo. Lo estable es `idColegio`;
  el id de fila cambia cada año.

Hay más, con el caso real que las originó, en `.memoria/` (si ese directorio todavía no
existe en el repo, la memoria del proyecto quedó en la máquina vieja — ver `ARRANQUE.md`).

---

## Cómo trabajar en este repo

**Entorno**: Windows 11, PowerShell 5.1 (sin `&&`, `||`, ternario ni `??` — usar `;` + `if ($?)`).
Rutas Windows. El proyecto vive en OneDrive: ojo con los locks de sincronización al escribir.

**`python` no está disponible.** Para cualquier cirugía sobre `index.html`, usar `node`.

**Editar `docs/index.html` (858 KB)**: no leerlo entero. Buscar con `Grep`, leer rangos
angostos. Para reemplazos múltiples, un script de Node con guarda de ocurrencias:

```js
function rep(a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error('ocurrencias=' + n + ' para: ' + a.slice(0, 90));
  s = s.replace(a, b);
}
```

**Chequear sintaxis** antes de dar nada por bueno — extraer el bloque `<script>` y correr
`node --check` sobre él:

```bash
node -e "const fs=require('fs'),os=require('os'),p=require('path');const s=fs.readFileSync('docs/index.html','utf8');const o=p.join(os.tmpdir(),'blk0.js');fs.writeFileSync(o,[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1]);console.log(o);"
# después: node --check <la ruta que imprimió>
```

(Ojo con las rutas tipo `/tmp/...` dentro del código de Node en Git Bash: no se convierten
y terminan en `C:\tmp`, que no existe. Por eso el `os.tmpdir()`.)

**Probar en el navegador** sin tocar datos reales: `preview_start {name:"admisiones"}`
levanta el server local (ver `.claude/launch.json`). Para entrar al panel sin login:

```js
_authUser = {email:'x@austinebs-ah.edu.ar'};   // es un let de módulo: asignación pelada, NO window._authUser
document.getElementById('s-portal').style.display = 'none';
document.getElementById('s-login').style.display  = 'none';
document.getElementById('s-panel').style.setProperty('display','flex','important');  // ='' solo no alcanza
```

Secciones: `s-portal`, `s-postulacion`, `s-reagenda`, `s-login`, `s-panel`, `ov`, `toast`.
Las funciones sí están en `window`, así que se pueden stubear (`window.saveDB`,
`window.enviarMailAdmin`, `window.confirm`) para probar envíos sin mandar nada.

---

## Reglas duras

- **Nunca escribir un token, API key o password en un archivo ni en un commit.**
  Los secretos van a variables de entorno de usuario de Windows; los configs los referencian
  con `${VAR}`.
- **Este repo es público.** Todo lo que se commitea queda a la vista. Nada de datos de
  familias, alumnos ni credenciales.
- **Nunca commitear CSV.** El padrón vive en Firestore. `.gitignore` ya los bloquea.

---

## Deploy

```bash
git add docs/index.html
git commit -m "fix(area): qué cambió"
git push origin main
# GitHub Pages publica en ~1 min → https://admisionesaustin.com.ar
```

Verificar en producción, no asumir:

```bash
curl -s https://admisionesaustin.com.ar/ | grep -c "nombreDeLaFuncionNueva"
```

Si el cambio toca plantillas de mail, tarifas o disponibilidad, el push **no alcanza**:
alguien del staff tiene que entrar al panel con Google para que se publique a la nube y al
Apps Script.
