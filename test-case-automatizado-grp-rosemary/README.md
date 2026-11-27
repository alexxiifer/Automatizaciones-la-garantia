# Test Case Automatizado — Grupo Rosemary (Épica 5 · HU-08 AC-08.1)

Suite automatizada End-to-End con **Playwright + TypeScript** para verificar de forma **visible, dual (Backend API + Frontend UI) y repetible** el criterio **HU-08 · AC-08.1** sobre el deploy oficial de UMSSY (`https://dev-umssy.zer4c.dev`):

> *"Dada una experiencia nueva con una habilidad reconocida que aún no figura en el perfil general, cuando el guardado finaliza correctamente, entonces la habilidad aparece en el listado general sin recargar la página."*

---

## Qué hace esta prueba automáticamente

1. **Autenticación real (UI + Backend):** Inicia sesión en `/login` interceptando `POST /api/auth/login` (`HTTP 200/201` y verificación de JWT).
2. **Precondición inteligente:** Consulta `GET /api/profile/me/skills` y el DOM de `/profile` para elegir 2 habilidades reconocidas del catálogo que **aún no existen** en el perfil actual (por ejemplo `Terraform` y `Kubernetes`).
3. **Registro visual:** Abre *Añadir experiencia*, completa el formulario a velocidad legible con cursor visual rojo en pantalla y guarda.
4. **Verificación Dual Backend + Frontend:**
   - Intercepta en vivo `POST /api/work-experiences` (`HTTP 201` + `UUID` creado) y el refetch `GET /api/profile/me/skills` (`HTTP 200` con las habilidades ya sincronizadas).
   - Comprueba en la sección `Habilidades` (`#skills`) que ambos chips aparezcan **sin recargar la página (`sin F5`)** y sin botón `X`.
5. **Persistencia tras recarga (`F5`):** Ejecuta `page.reload()` y confirma que tanto la experiencia como las habilidades persisten desde base de datos.
6. **Limpieza automática:** Elimina la experiencia temporal desde la UI interceptando `DELETE /api/work-experiences/{id}` (`HTTP 200/204`) —y tiene respaldo por API en `finally`— para dejar siempre limpia la cuenta.
7. **Evidencias por fecha y hora:** Guarda todo en una carpeta nueva única sin sobrescribir corridas previas.

---

## Requisitos e Instalación

Requiere **Node.js 18+** (recomendado Node 22). Entra únicamente a esta carpeta:

```bash
cd test-case-automatizado-grp-rosemary
npm install
npx playwright install chromium
```

---

## Configuración segura de credenciales (sin exponer contraseñas)

Las credenciales **nunca** se guardan en el repositorio. Tienes dos formas de usarlas:

### Opción 1: Archivo `.env` local (ideal si lo corres varias veces)

```bash
cp .env.example .env
```

En Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edita `.env` con una cuenta **Estudiante** válida de UMSSY (`.env` está en `.gitignore`, Git nunca lo subirá):

```dotenv
UMSSY_EMAIL=tu_cuenta_estudiante@umssy.test
UMSSY_PASSWORD=TuPassword
```

### Opción 2: Sin crear `.env` (pregunta oculta en consola)

Si no creas `.env`, al ejecutar la prueba la terminal te pedirá el correo y luego la contraseña **oculta con asteriscos (`****`)** solo en memoria para esa ejecución, sin guardarla en ningún archivo.

---

## Cómo ejecutarlo

**Modo visual en Chrome en pantalla (recomendado):**

```bash
npm run test:hu08
```

**Modo silencioso sin abrir ventana (`headless`):**

```bash
npm run test:hu08:headless
```

**Ver también el reporte nativo de Playwright:**

```bash
npm run test:report
```

---

## Qué archivos genera cada ejecución

Cada corrida crea automáticamente una carpeta nueva con la fecha y hora exacta (hora de Bolivia) y el resultado (`PASS` o `FAIL`):

```text
evidencias/
└── 2026-11-27_09-30-15_PASS/
    ├── Reporte_Interactivo_HU08_AC08_1.html   # Video incrustado, filtros por capa, JSON API y capturas ampliables
    ├── Reporte_Automatizado_HU08_AC08_1.pdf   # Reporte formal en Arial con trazabilidad API + 7 capturas
    ├── video_hu08_ac08_1.webm                 # Grabación completa de la prueba en Chrome (1280x720)
    ├── execution_result.json                  # Resumen estructurado de tiempos y peticiones HTTP
    └── screenshots/                           # Capturas PNG paso a paso (paso_01..paso_07)
```

> Puedes abrir `Reporte_Interactivo_HU08_AC08_1.html` directamente en cualquier navegador (doble clic) para reproducir el video, revisar las capturas y desplegar los payloads JSON capturados del backend.
