import { test, expect, type Page, type Locator } from "@playwright/test";

// ───────────────────────── Modo de exposición ─────────────────────────
// UMSSPIRA_DEMO=1 → cursor visible, mouse con trayectoria, tecleo humano y pausas.
// Sin la variable, el test corre a velocidad normal (CI).
const modoDemostracion = process.env.UMSSPIRA_DEMO === "1";

test.use({
  launchOptions: modoDemostracion ? { slowMo: 500 } : {},
  viewport: { width: 1366, height: 768 },
});

const pausa = (page: Page, ms = 1200) => (modoDemostracion ? page.waitForTimeout(ms) : Promise.resolve());

async function instalarCursor(page: Page) {
  if (!modoDemostracion) return;
  await page.addInitScript(() => {
    const instalar = () => {
      if (document.getElementById("pw-cursor")) return;
      const c = document.createElement("div");
      c.id = "pw-cursor";
      c.style.cssText =
        "position:fixed;top:-50px;left:-50px;width:22px;height:22px;border-radius:50%;" +
        "background:rgba(255,0,0,.55);border:2px solid #fff;box-shadow:0 0 6px rgba(0,0,0,.6);" +
        "z-index:2147483647;pointer-events:none;transform:translate(-50%,-50%) scale(1);" +
        "transition:transform .1s;";
      document.documentElement.appendChild(c);
      document.addEventListener(
        "mousemove",
        (e) => {
          c.style.left = e.clientX + "px";
          c.style.top = e.clientY + "px";
        },
        true,
      );
      document.addEventListener(
        "mousedown",
        () => {
          c.style.transform = "translate(-50%,-50%) scale(.6)";
        },
        true,
      );
      document.addEventListener(
        "mouseup",
        () => {
          c.style.transform = "translate(-50%,-50%) scale(1)";
        },
        true,
      );
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", instalar);
    else instalar();
  });
}

// Desliza el mouse hasta el centro del elemento (trayectoria de 30 pasos).
async function moverA(page: Page, destino: Locator) {
  if (!modoDemostracion) return;
  await destino.scrollIntoViewIfNeeded();
  const caja = await destino.boundingBox();
  if (!caja) return;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2, { steps: 30 });
  await pausa(page, 300);
}

async function clic(page: Page, destino: Locator) {
  await moverA(page, destino);
  await destino.click();
}

// Tecleo humano: tecla por tecla en modo demo; fill() normal en CI.
async function escribir(page: Page, destino: Locator, texto: string) {
  if (!modoDemostracion) {
    await destino.fill(texto);
    return;
  }
  await moverA(page, destino);
  await destino.click();
  await destino.pressSequentially(texto, { delay: 250 });
}

// Resalta el elemento con el contorno de Playwright para que el público vea qué se verifica.
async function resaltar(destino: Locator) {
  if (modoDemostracion) await destino.highlight();
}

// Sprint 3 · La Garantía — Equipo B · EPIC 5 · HU-09 · F-07.
// Funcional negativa: partición de equivalencia de requisitos idénticos.
test("TC5-S3-09-06: un requisito técnico idéntico no se agrega dos veces", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "La entrada protegida de contraseña utiliza CDP de Chromium.");
  if (modoDemostracion) {
    test.setTimeout(300_000);
  }

  const correo = process.env.UMSSPIRA_EMPRESA_EMAIL;
  const clave = process.env.UMSSPIRA_EMPRESA_PASSWORD;
  const encabezado = page.getByRole("banner");
  const requisito = page.getByPlaceholder("Escribe un requisito y presiona Enter", { exact: true });
  // DOM confirmado: el campo, el contador y el div de chips son hermanos.
  const seccionRequisitos = page.locator("form > div").filter({ has: requisito });
  const contador = seccionRequisitos.locator("#requirement-limit");
  const chips = seccionRequisitos.locator(":scope > div > button");
  const chipSQL = seccionRequisitos.getByRole("button", { name: "SQL ×", exact: true });

  await instalarCursor(page); // antes del primer goto

  await test.step("Preparación — Autenticarse como Empresa y abrir TechSolution2 sin borrador", async () => {
    if (!correo || !clave) {
      throw new Error("Configura UMSSPIRA_EMPRESA_EMAIL y UMSSPIRA_EMPRESA_PASSWORD en .env.");
    }
    // La fixture estándar proporciona un contexto nuevo, sin una sesión ni formulario anteriores.
    await page.goto("https://umsspira-sooty.vercel.app/");
    await pausa(page);
    await clic(page, encabezado.getByRole("link", { name: "Iniciar sesión", exact: true }));
    await expect(page).toHaveURL("https://umsspira-sooty.vercel.app/login");
    await escribir(page, page.getByRole("textbox", { name: "Correo electrónico *", exact: true }), correo);
    const campoClave = page.getByRole("textbox", { name: "Contraseña *", exact: true });
    await moverA(page, campoClave);
    await campoClave.focus();
    // fill(clave) registra su valor en los pasos HTML. CDP introduce texto real
    // con el foco en el campo y registra solo el nombre del comando, sin la clave.
    const tecladoSeguro = await page.context().newCDPSession(page);
    try {
      await tecladoSeguro.send("Input.insertText", { text: clave });
    } finally {
      await tecladoSeguro.detach();
    }
    try {
      await clic(page, page.getByRole("button", { name: "Ingresar al Portal ->", exact: true }));
      await expect(page).toHaveURL("https://umsspira-sooty.vercel.app/companies");
    } finally {
      // Si el login falla, evitar que el contexto de error conserve el campo sensible.
      if (await campoClave.isVisible()) {
        await campoClave.fill("");
      }
    }
    await expect(encabezado.getByText("Empresa", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "TechSolution2", exact: true })).toBeVisible();
    await pausa(page);
  });

  await test.step("1. Abrir Bolsa de trabajo", async () => {
    await clic(page, encabezado.getByRole("button", { name: "Bolsa de trabajo", exact: true }));
    await expect(encabezado.getByRole("link", { name: "Publicar una vacante", exact: true })).toBeVisible();
    await pausa(page);
  });

  await test.step("2. Abrir el formulario vacío de publicación", async () => {
    await clic(page, encabezado.getByRole("link", { name: "Publicar una vacante", exact: true }));
    await expect(page).toHaveURL("https://umsspira-sooty.vercel.app/empresa/vacantes/publicar");
    await expect(page.getByRole("heading", { name: "Publicar una vacante", exact: true })).toBeVisible();
    await expect(requisito).toBeVisible();
    await expect(requisito).toHaveValue("");
    await expect(chips).toHaveCount(0);
    await expect(contador).toHaveText("0 de 30 requisitos");
    await resaltar(contador);
    await pausa(page);
  });

  await test.step("3. Introducir SQL sin agregarlo todavía", async () => {
    await escribir(page, requisito, "SQL");
    await expect(requisito).toHaveValue("SQL");
    await expect(chips).toHaveCount(0);
    await expect(contador).toHaveText("0 de 30 requisitos");
    await pausa(page);
  });

  await test.step("4. Agregar SQL mediante Enter", async () => {
    await requisito.press("Enter");
    await expect(chips).toHaveCount(1);
    await expect(chips).toHaveText(["SQL ×"]);
    await expect(chipSQL).toBeVisible();
    await expect(requisito).toHaveValue("");
    await expect(contador).toHaveText("1 de 30 requisitos");
    await resaltar(chipSQL);
    await pausa(page);
  });

  await test.step("5. Introducir nuevamente SQL y conservar el requisito original", async () => {
    await escribir(page, requisito, "SQL");
    await expect(requisito).toHaveValue("SQL");
    await expect(chips).toHaveCount(1);
    await expect(chipSQL).toBeVisible();
    await expect(contador).toHaveText("1 de 30 requisitos");
    await pausa(page);
  });

  await test.step("6. Intentar agregar el duplicado y verificar un único SQL", async () => {
    await moverA(page, requisito);
    await requisito.press("Enter");
    await expect(chips, "El duplicado no debe crear un segundo chip").toHaveCount(1);
    await expect(chips).toHaveText(["SQL ×"]);
    await expect(chipSQL).toHaveCount(1);
    await expect(chipSQL).toBeVisible();
    await expect(contador).toHaveText("1 de 30 requisitos");
    await resaltar(chipSQL);
    await resaltar(contador);
    await pausa(page, 2500);
  });
});
