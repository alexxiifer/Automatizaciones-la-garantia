# UMSSY Playwright QA — TC-V12-062

Proyecto académico de automatización QA para verificar un único caso de prueba de UMSSY: el aviso de afinidad debe explicar que la afinidad sirve como guía para priorizar vacantes y que no garantiza una contratación.

> Resultado anterior registrado: `1 passed (7.7s)`. Este dato corresponde a una ejecución previa contra el entorno de desarrollo; no es una nueva ejecución ni una medición de rendimiento.

## Tecnologías

- **Playwright** controla el navegador y proporciona localizadores, esperas automáticas, aserciones y reportes.
- **TypeScript** añade comprobación estática de tipos para detectar errores antes de abrir el navegador.
- **dotenv** carga las credenciales locales desde `.env` sin escribirlas en el código.

## Ficha del caso de prueba

| Campo | Detalle |
| --- | --- |
| ID | TC-V12-062 |
| Historia / épica | HU-06 / Épica 5 |
| Objetivo | Comprobar que el aviso indique que la afinidad es una guía para priorizar y no garantiza contratación. |
| Rol | Titulado |
| Precondiciones | Cuenta Titulado válida, credenciales locales, acceso al entorno de desarrollo y Chromium instalado por Playwright. |
| Recorrido | Iniciar sesión → Vacantes → Vacantes para ti → validar el aviso. |
| Resultado esperado | Son visibles el título “¿Qué es la afinidad?” y el mensaje completo definido en el TC. |

## Instalación

Requisitos recomendados: Node.js 22 y npm 10. Desde la raíz del proyecto:

```bash
npm ci
npx playwright install chromium
```

## Credenciales locales

Copia la plantilla y edita únicamente el archivo local:

```bash
cp .env.example .env
```

Completa las variables dentro de `.env`:

```dotenv
UMSSY_EMAIL=
UMSSY_PASSWORD=
```

No agregues `.env` al repositorio ni compartas sus valores. Las credenciales y la sesión iniciada en una computadora no se transfieren al clonar el proyecto; cada integrante debe configurar su propia cuenta autorizada.

## Ejecutar únicamente TC-V12-062

```bash
npx playwright test tests/tc-062-aviso-afinidad.spec.ts --project=chromium --headed --workers=1 --retries=0
```

El navegador se abre de forma visible, se usa un solo trabajador y no hay reintentos que oculten un primer fallo.

Para abrir el último reporte HTML generado:

```bash
npx playwright show-report
```

## Cómo está organizada la prueba

- `test` declara el caso TC-V12-062.
- `test.step` separa el reporte en inicio de sesión, navegación y validación del aviso.
- Los localizadores semánticos (`getByLabel`, `getByRole` y `getByText`) buscan controles según su significado accesible, no mediante selectores CSS frágiles.
- El enlace “Vacantes para ti” se limita a la navegación “Menú principal” para evitar confundirlo con otro enlace de igual nombre.
- `expect` comprueba la URL, la visibilidad del título y que el aviso visible contenga el mensaje completo. Las aserciones de Playwright esperan automáticamente durante un tiempo limitado.

La configuración desactiva trazas, video y capturas automáticas para evitar registrar las credenciales durante el inicio de sesión.

## Ejecución manual en GitHub Actions

El workflow no se ejecuta con cada `push`. Un responsable debe crear estos **Repository secrets** en GitHub:

- `UMSSY_EMAIL`
- `UMSSY_PASSWORD`

Después puede ir a **Actions → Playwright Tests → Run workflow**. El workflow ejecuta solamente TC-V12-062 en Chromium. Los valores de los secrets no deben escribirse en archivos ni en el historial del repositorio.

## Problemas frecuentes

- **Variables faltantes:** comprueba que `.env` exista en la raíz y que ambas variables tengan valor. No publiques el contenido.
- **Chromium no instalado:** ejecuta `npx playwright install chromium`.
- **Error de autenticación:** confirma que la cuenta sea válida, tenga rol Titulado y pueda acceder al entorno. No cambies el resultado esperado para ocultar el problema.
- **Localizador ambiguo:** ocurre cuando dos elementos coinciden. Acota el localizador a una región semántica, como se hace con “Menú principal”. No soluciones la sincronización con pausas fijas.

## Alcance

Que TC-V12-062 resulte aprobado demuestra únicamente el comportamiento cubierto por este recorrido y con las precondiciones usadas. No demuestra que toda la plataforma UMSSY, todos sus roles ni todas sus funcionalidades funcionen correctamente.
