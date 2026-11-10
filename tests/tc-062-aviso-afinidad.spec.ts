import { test, expect } from '@playwright/test';

test('TC-V12-062: el aviso aclara que la afinidad no garantiza contratación', async ({ page }) => {
  const correo = process.env.UMSSY_EMAIL;
  const clave = process.env.UMSSY_PASSWORD;

  if (!correo || !clave) {
    throw new Error('Falta configurar UMSSY_EMAIL y UMSSY_PASSWORD');
  }

  await test.step('Iniciar sesión como Titulado', async () => {
    await page.goto('https://dev-umssy.zer4c.dev/login');

    await page.getByLabel('Correo electrónico', { exact: true }).fill(correo);

    await page.getByLabel('Contraseña', { exact: true }).fill(clave);

    await page.getByRole('button', {
      name: 'Iniciar sesión',
      exact: true,
    }).click();

    await expect(page).toHaveURL(/\/dashboard\/?$/);
  });

  await test.step('Abrir Vacantes para ti', async () => {
    await page.getByRole('button', {
      name: 'Vacantes',
      exact: true,
    }).click();

    await page.getByRole('navigation', {
      name: 'Menú principal',
    }).getByRole('link', {
      name: 'Vacantes para ti',
      exact: true,
    }).click();

    await expect(page.getByRole('heading', {
      name: 'Vacantes para ti',
      exact: true,
    })).toBeVisible();
  });

  await test.step('Validar el aviso de afinidad', async () => {
    const avisoAfinidad = page.getByRole('complementary').filter({
      hasText: '¿Qué es la afinidad?',
    });

    await expect(page.getByText('¿Qué es la afinidad?', {
      exact: true,
    })).toBeVisible();

    await expect(avisoAfinidad).toBeVisible();
    await expect(avisoAfinidad).toContainText(
      'Comparamos tus habilidades con las que pide cada vacante para calcular su afinidad; es una guía para priorizar, no una garantía de contratación.',
    );
  });
});
