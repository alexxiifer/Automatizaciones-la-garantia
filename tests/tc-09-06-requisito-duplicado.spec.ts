import { test, expect } from '@playwright/test';

// Modo de exposición: ralentiza las acciones sin añadir esperas al flujo funcional.
const modoDemostracion = process.env.UMSSPIRA_DEMO === '1';
test.use({ launchOptions: modoDemostracion ? { slowMo: 1200 } : {} });

// Sprint 3 · La Garantía — Equipo B · EPIC 5 · HU-09 · F-07.
// Funcional negativa: partición de equivalencia de requisitos idénticos.
test('TC5-S3-09-06: un requisito técnico idéntico no se agrega dos veces', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'La entrada protegida de contraseña utiliza CDP de Chromium.');
  if (modoDemostracion) {
    test.setTimeout(120_000);
  }

  const correo = process.env.UMSSPIRA_EMPRESA_EMAIL;
  const clave = process.env.UMSSPIRA_EMPRESA_PASSWORD;
  const encabezado = page.getByRole('banner');
  const requisito = page.getByPlaceholder('Escribe un requisito y presiona Enter', { exact: true });
  // DOM confirmado: el campo, el contador y el div de chips son hermanos.
  const seccionRequisitos = page.locator('form > div').filter({ has: requisito });
  const contador = seccionRequisitos.locator('#requirement-limit');
  const chips = seccionRequisitos.locator(':scope > div > button');
  const chipSQL = seccionRequisitos.getByRole('button', { name: 'SQL ×', exact: true });

  await test.step('Preparación — Autenticarse como Empresa y abrir TechSolution2 sin borrador', async () => {
    if (!correo || !clave) {
      throw new Error('Configura UMSSPIRA_EMPRESA_EMAIL y UMSSPIRA_EMPRESA_PASSWORD en .env.');
    }
    // La fixture estándar proporciona un contexto nuevo, sin una sesión ni formulario anteriores.
    await page.goto('https://umsspira-sooty.vercel.app/');
    await encabezado.getByRole('link', { name: 'Iniciar sesión', exact: true }).click();
    await expect(page).toHaveURL('https://umsspira-sooty.vercel.app/login');
    await page.getByRole('textbox', { name: 'Correo electrónico *', exact: true }).fill(correo);
    const campoClave = page.getByRole('textbox', { name: 'Contraseña *', exact: true });
    await campoClave.focus();
    // fill(clave) registra su valor en los pasos HTML. CDP introduce texto real
    // con el foco en el campo y registra solo el nombre del comando, sin la clave.
    const tecladoSeguro = await page.context().newCDPSession(page);
    try {
      await tecladoSeguro.send('Input.insertText', { text: clave });
    } finally {
      await tecladoSeguro.detach();
    }
    try {
      await page.getByRole('button', { name: 'Ingresar al Portal ->', exact: true }).click();
      await expect(page).toHaveURL('https://umsspira-sooty.vercel.app/companies');
    } finally {
      // Si el login falla, evitar que el contexto de error conserve el campo sensible.
      if (await campoClave.isVisible()) {
        await campoClave.fill('');
      }
    }
    await expect(encabezado.getByText('Empresa', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'TechSolution2', exact: true })).toBeVisible();
  });

  await test.step('1. Abrir Bolsa de trabajo', async () => {
    await encabezado.getByRole('button', { name: 'Bolsa de trabajo', exact: true }).click();
    await expect(encabezado.getByRole('link', { name: 'Publicar una vacante', exact: true })).toBeVisible();
  });

  await test.step('2. Abrir el formulario vacío de publicación', async () => {
    await encabezado.getByRole('link', { name: 'Publicar una vacante', exact: true }).click();
    await expect(page).toHaveURL('https://umsspira-sooty.vercel.app/empresa/vacantes/publicar');
    await expect(page.getByRole('heading', { name: 'Publicar una vacante', exact: true })).toBeVisible();
    await expect(requisito).toBeVisible();
    await expect(requisito).toHaveValue('');
    await expect(chips).toHaveCount(0);
    await expect(contador).toHaveText('0 de 30 requisitos');
  });

  await test.step('3. Introducir SQL sin agregarlo todavía', async () => {
    await requisito.fill('SQL');
    await expect(requisito).toHaveValue('SQL');
    await expect(chips).toHaveCount(0);
    await expect(contador).toHaveText('0 de 30 requisitos');
  });

  await test.step('4. Agregar SQL mediante Enter', async () => {
    await requisito.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(chips).toHaveText(['SQL ×']);
    await expect(chipSQL).toBeVisible();
    await expect(requisito).toHaveValue('');
    await expect(contador).toHaveText('1 de 30 requisitos');
  });

  await test.step('5. Introducir nuevamente SQL y conservar el requisito original', async () => {
    await requisito.fill('SQL');
    await expect(requisito).toHaveValue('SQL');
    await expect(chips).toHaveCount(1);
    await expect(chipSQL).toBeVisible();
    await expect(contador).toHaveText('1 de 30 requisitos');
  });

  await test.step('6. Intentar agregar el duplicado y verificar un único SQL', async () => {
    await requisito.press('Enter');
    await expect(chips, 'El duplicado no debe crear un segundo chip').toHaveCount(1);
    await expect(chips).toHaveText(['SQL ×']);
    await expect(chipSQL).toHaveCount(1);
    await expect(chipSQL).toBeVisible();
    await expect(contador).toHaveText('1 de 30 requisitos');
  });
});
