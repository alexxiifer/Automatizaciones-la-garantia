# Guion de presentación — TC-V12-062 (aprox. 5 minutos)

## 0:00–0:40 — Objetivo

“Este proyecto automatiza el caso TC-V12-062 de UMSSY para el rol Titulado. El objetivo es comprobar que, al entrar a Vacantes para ti, el sistema muestre un aviso que explique dos ideas: la afinidad ayuda a priorizar vacantes y no garantiza una contratación. El alcance es deliberadamente pequeño: automatizamos un solo caso, no toda la plataforma.”

## 0:40–1:20 — Tecnología

“Usamos Playwright con TypeScript. Playwright abre y controla Chromium, localiza elementos por su significado accesible y realiza aserciones con espera automática. TypeScript comprueba tipos antes de ejecutar y ayuda a detectar errores de código. Las credenciales se leen desde variables de entorno cargadas mediante `.env`; el archivo real está excluido de Git.”

## 1:20–2:45 — Partes principales del código

Abrir `tests/tc-062-aviso-afinidad.spec.ts` y explicar:

1. `test` define el caso completo y lee `UMSSY_EMAIL` y `UMSSY_PASSWORD`.
2. La validación inicial falla de forma clara si faltan variables, en lugar de intentar iniciar sesión con datos vacíos.
3. El primer `test.step` abre el login, usa `getByLabel` para completar correo y contraseña, pulsa el botón accesible “Iniciar sesión” y comprueba la URL del panel.
4. El segundo `test.step` abre “Vacantes” y selecciona “Vacantes para ti”. El enlace está acotado a la región “Menú principal” porque la interfaz contiene otro enlace con el mismo nombre.
5. El tercer `test.step` localiza el aviso semántico, comprueba que sea visible y valida el título y el mensaje completo con `expect`.

“No usamos tiempos de espera fijos. Playwright espera automáticamente hasta que el elemento cumpla la condición o venza el tiempo configurado.”

## 2:45–3:40 — Demostración desde la terminal

Antes de empezar, confirmar localmente que `.env` está configurado sin mostrarlo. Ejecutar únicamente:

```bash
npx playwright test tests/tc-062-aviso-afinidad.spec.ts --project=chromium --headed --workers=1 --retries=0
```

Explicar mientras se ejecuta:

- `--project=chromium`: limita el navegador.
- `--headed`: permite observar el recorrido.
- `--workers=1`: usa un solo trabajador.
- `--retries=0`: presenta el resultado del primer intento sin reintentos.

No prometer el resultado antes de verlo. Informar exactamente lo que muestre esa ejecución.

## 3:40–4:15 — Interpretación del reporte

Abrir el reporte con:

```bash
npx playwright show-report
```

“El reporte identifica el caso, su duración, sus pasos y el punto exacto de un posible fallo. El resultado anterior registrado fue `1 passed (7.7s)`, pero pertenece a una ejecución previa. Una nueva demostración debe reportarse por separado.”

## 4:15–5:00 — Preguntas frecuentes

### ¿Qué es una aserción?

Es una comprobación automática entre el estado observado y el esperado. Por ejemplo, `toBeVisible` exige que un elemento esté visible y `toContainText` exige que el aviso contenga el texto definido.

### ¿Cuándo falla el caso?

Falla si no se puede autenticar con las precondiciones correctas, si no se completa la navegación, si el título no está visible o si falta o cambia el mensaje completo esperado. Después se clasifica la causa como script, datos, entorno o aplicación.

### ¿Por qué usar variables de entorno?

Para separar los secretos del código y evitar publicarlos en Git. Cada integrante configura localmente una cuenta autorizada; el repositorio solo contiene `.env.example` con valores vacíos.

### ¿Por qué 7.7 segundos no mide el rendimiento del sistema?

Porque es la duración total de una ejecución automatizada e incluye apertura del navegador, navegación, esperas, autenticación y trabajo del equipo local y de la red. No es una prueba de carga ni una medición controlada de tiempos de respuesta.

## Cierre

“La automatización aporta una verificación repetible y legible del requisito de transparencia del aviso. Su resultado debe interpretarse dentro del alcance del TC-V12-062 y no como certificación completa de UMSSY.”
