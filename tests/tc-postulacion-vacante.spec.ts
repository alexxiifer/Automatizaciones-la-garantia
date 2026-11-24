import { test, expect, Page, Locator } from '@playwright/test';

/**
 * Injects a visible mouse cursor overlay that tracks mouse movements and click ripples.
 */
async function enableVisualCursor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (document.getElementById('playwright-virtual-cursor')) return;

    const cursor = document.createElement('div');
    cursor.id = 'playwright-virtual-cursor';
    cursor.style.cssText = `
      position: fixed;
      width: 20px;
      height: 20px;
      background: rgba(239, 68, 68, 0.9);
      border: 2px solid #ffffff;
      border-radius: 50%;
      pointer-events: none;
      z-index: 2147483647;
      transform: translate(-50%, -50%);
      box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);
      transition: transform 0.1s ease, width 0.1s, height 0.1s;
    `;
    document.documentElement.appendChild(cursor);

    window.addEventListener(
      'mousemove',
      (event: MouseEvent) => {
        cursor.style.left = `${event.clientX}px`;
        cursor.style.top = `${event.clientY}px`;
      },
      true,
    );

    window.addEventListener(
      'mousedown',
      () => {
        cursor.style.transform = 'translate(-50%, -50%) scale(0.65)';
        cursor.style.backgroundColor = 'rgba(220, 38, 38, 1)';
      },
      true,
    );

    window.addEventListener(
      'mouseup',
      () => {
        cursor.style.transform = 'translate(-50%, -50%) scale(1)';
        cursor.style.backgroundColor = 'rgba(239, 68, 68, 0.9)';
      },
      true,
    );
  });
}

/**
 * Moves the mouse smoothly towards the element before clicking,
 * simulating natural human eye-hand coordination.
 */
async function humanClick(page: Page, locator: Locator): Promise<void> {
  await locator.waitFor({ state: 'visible' });
  await locator.scrollIntoViewIfNeeded();

  const box = await locator.boundingBox();
  if (box) {
    const targetX = box.x + box.width / 2;
    const targetY = box.y + box.height / 2;

    // Glide cursor smoothly across the screen towards target
    await page.mouse.move(targetX, targetY, { steps: 25 });
    await page.waitForTimeout(250); // Natural micro-pause before clicking
  }

  await locator.click();
  await page.waitForTimeout(1000); // Natural pause to observe the action
}

/**
 * Types text character-by-character at a natural human typing pace.
 */
async function humanType(page: Page, locator: Locator, text: string): Promise<void> {
  await humanClick(page, locator);
  // Natural typing speed (110ms between keystrokes)
  await locator.pressSequentially(text, { delay: 110 });
  await page.waitForTimeout(600); // Brief pause after typing
}

test('TC-V12-070: postulación a vacante desde la bolsa de empleo', async ({ page }) => {
  // Generous timeout for human-paced demonstration
  test.setTimeout(120000);

  // Enable the visible cursor indicator
  await enableVisualCursor(page);

  const email = process.env.UMSSY_EMAIL;
  const password = process.env.UMSSY_PASSWORD;

  if (!email || !password) {
    throw new Error('Missing UMSSY_EMAIL and UMSSY_PASSWORD in environment variables');
  }

  // 1. Go to page https://umsspira-sooty.vercel.app/ (landing at /portal/institucional)
  // and click the "Iniciar sesión" button
  await test.step('1. Ir a la página https://umsspira-sooty.vercel.app/ y pulsar Iniciar sesión', async () => {
    await page.goto('https://umsspira-sooty.vercel.app/');
    await expect(page).toHaveURL(/\/portal\/institucional/);
    await page.waitForTimeout(1000);

    const loginLink = page.getByRole('link', { name: /iniciar sesi[oó]n/i }).first();
    await humanClick(page, loginLink);

    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
    await page.waitForTimeout(1200);
  });

  // 2. User and password from env
  await test.step('2. Ingresar credenciales desde el entorno e iniciar sesión', async () => {
    const emailInput = page.locator('input[type="email"], #email');
    const passwordInput = page.locator('input[type="password"], #password');

    await humanType(page, emailInput, email);
    await humanType(page, passwordInput, password);

    const submitBtn = page.getByRole('button', { name: /ingresar al portal/i });
    await humanClick(page, submitBtn);

    await expect(page).toHaveURL(/\/(portal|dashboard)/, { timeout: 15000 });
    await page.waitForTimeout(1500);
  });

  // 3. In the navbar there is a button "Bolsa de vacantes", that will go to /job-postings
  await test.step('3. En la barra de navegación, pulsar Bolsa de vacantes', async () => {
    const jobPostingsNav = page
      .getByRole('banner')
      .getByRole('link', { name: /bolsa de (vacantes|trabajo)/i })
      .or(page.locator('header a[href="/job-postings"], nav a[href="/job-postings"]'))
      .first();

    await humanClick(page, jobPostingsNav);

    await expect(page).toHaveURL(/\/job-postings/, { timeout: 15000 });
    await page.waitForTimeout(1500);
  });

  // 4. A table with many offers will show, click in the first in the table button 'Ver oferta'
  await test.step('4. En la tabla de ofertas, pulsar el primer botón Ver oferta', async () => {
    const firstRow = page.locator('table tbody tr').first();
    await expect(firstRow).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);

    const firstOfferLink = firstRow.getByRole('link', { name: /ver oferta/i });
    await humanClick(page, firstOfferLink);

    await expect(page).toHaveURL(/\/job-postings\/detalle/, { timeout: 15000 });
    await page.waitForTimeout(1500);
  });

  // 5. Click in the button 'Ver comparación'
  await test.step('5. Pulsar el botón Ver comparación', async () => {
    const compareButton = page.getByRole('button', { name: /ver comparaci[oó]n/i });
    await humanClick(page, compareButton);
    await page.waitForTimeout(1500);
  });

  // 6. Click in the button 'Postularme'
  await test.step('6. Pulsar el botón Postularme', async () => {
    const applyButton = page.getByRole('button', { name: /postularme/i });

    if (await applyButton.isVisible()) {
      await humanClick(page, applyButton);
      await expect(page.getByText(/ya te postulaste/i)).toBeVisible({ timeout: 10000 });
    } else {
      // If already applied in a previous run, verify the applied status is visible
      await expect(page.getByText(/ya te postulaste/i)).toBeVisible({ timeout: 10000 });
    }

    await page.waitForTimeout(2000); // Final pause to admire the result
  });
});
