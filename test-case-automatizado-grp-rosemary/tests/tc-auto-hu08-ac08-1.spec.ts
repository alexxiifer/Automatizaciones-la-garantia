import { test, expect, Locator, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

interface ApiTrace {
  method: string;
  endpoint: string;
  httpStatus: number;
  latencyMs: number;
  requestSummary?: unknown;
  responseSummary?: unknown;
}

interface StepRecord {
  stepNumber: number;
  title: string;
  layer: 'Backend + Frontend' | 'Frontend' | 'Backend';
  actionDescription: string;
  expectedResult: string;
  actualResult: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  screenshotFile: string;
  apiTrace?: ApiTrace;
  frontendChecks: string[];
}

const RUN_DIR = process.env.QA_RUN_DIR
  ? path.resolve(process.env.QA_RUN_DIR)
  : path.resolve(__dirname, '..', 'evidencias', 'ultima-ejecucion');
const SHOTS_DIR = path.join(RUN_DIR, 'screenshots');

test.describe('HU-08 AC-08.1 — Sincronización de habilidades sin recarga (Backend + Frontend + Visual)', () => {
  const BASE_URL = 'https://dev-umssy.zer4c.dev';
  const BASE_API_URL = 'https://dev-api-umssy.zer4c.dev/api';
  const COMPANY_NAME = 'QA Auto AC-08.1 Corp';
  const POSITION_NAME = 'Ingeniero DevOps QA';

  async function enableVisualCursor(page: Page) {
    await page.addInitScript(() => {
      if (document.getElementById('qa-visual-cursor')) return;
      const dot = document.createElement('div');
      dot.id = 'qa-visual-cursor';
      dot.style.cssText = [
        'position:fixed',
        'width:18px',
        'height:18px',
        'border-radius:50%',
        'background:rgba(220,38,38,0.85)',
        'border:2px solid #ffffff',
        'box-shadow:0 0 8px rgba(0,0,0,0.35)',
        'pointer-events:none',
        'z-index:2147483647',
        'transform:translate(-50%,-50%)',
        'transition:transform 0.08s ease',
      ].join(';');
      document.documentElement.appendChild(dot);
      window.addEventListener('mousemove', (e) => {
        dot.style.left = `${e.clientX}px`;
        dot.style.top = `${e.clientY}px`;
      }, true);
      window.addEventListener('mousedown', () => {
        dot.style.transform = 'translate(-50%,-50%) scale(0.65)';
      }, true);
      window.addEventListener('mouseup', () => {
        dot.style.transform = 'translate(-50%,-50%) scale(1)';
      }, true);
    });
  }

  async function typeReadable(locator: Locator, text: string, delay = 22) {
    await locator.click();
    await locator.pressSequentially(text, { delay });
  }

  async function captureStepShot(page: Page, filename: string, title: string) {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const fullPath = path.join(SHOTS_DIR, filename);
    const buffer = await page.screenshot({ path: fullPath, fullPage: false });
    await test.info().attach(title, { body: buffer, contentType: 'image/png' });
    return `screenshots/${filename}`;
  }

  test('E2E Dual Backend + Frontend: Nueva experiencia sincroniza habilidades en el perfil sin F5', async ({ page, request }) => {
    const USER_EMAIL = process.env.UMSSY_EMAIL?.trim() || '';
    const USER_PASS = process.env.UMSSY_PASSWORD || '';
    if (!USER_EMAIL || !USER_PASS) {
      throw new Error('Faltan UMSSY_EMAIL y UMSSY_PASSWORD. Ejecuta mediante "npm run test:hu08" o configura .env.');
    }

    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    await enableVisualCursor(page);

    const suiteStart = Date.now();
    const steps: StepRecord[] = [];
    let authToken = '';
    let createdExpId = '';
    let targetSkills: [string, string] = ['Terraform', 'Kubernetes'];
    let overallStatus: 'PASS' | 'FAIL' = 'PASS';
    const activeStep: { current: { num: number; title: string; layer: StepRecord['layer']; start: number } | null } = {
      current: null,
    };

    const runStep = async (
      num: number,
      title: string,
      layer: StepRecord['layer'],
      fn: () => Promise<Omit<StepRecord, 'stepNumber' | 'title' | 'layer' | 'durationMs' | 'status'>>
    ) => {
      activeStep.current = { num, title, layer, start: Date.now() };
      await test.step(`Paso ${num}: ${title}`, async () => {
        const res = await fn();
        steps.push({
          stepNumber: num,
          title,
          layer,
          status: 'PASS',
          durationMs: Date.now() - activeStep.current!.start,
          ...res,
        });
      });
      activeStep.current = null;
    };

    try {
      // PASO 1
      await runStep(1, 'Autenticación en plataforma y verificación HTTP /api/auth/login', 'Backend + Frontend', async () => {
        await page.goto('/login');
        await expect(page).toHaveURL(/.*login/);

        await typeReadable(page.locator('input[type="email"], input[name="email"]'), USER_EMAIL);
        await typeReadable(page.locator('input[type="password"], input[name="password"]'), USER_PASS);
        await page.waitForTimeout(350);

        const apiStart = Date.now();
        const [loginRes] = await Promise.all([
          page.waitForResponse(
            (r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST',
            { timeout: 20000 }
          ),
          page.locator('button[type="submit"]').click(),
        ]);
        const latencyMs = Date.now() - apiStart;
        const loginJson = await loginRes.json();
        expect([200, 201]).toContain(loginRes.status());
        authToken = loginJson?.data?.accessToken || '';
        expect(authToken.length).toBeGreaterThan(20);

        await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
        await page.waitForTimeout(450);

        const shot = await captureStepShot(page, 'paso_01_login.png', 'Paso 1: Sesión iniciada');
        return {
          actionDescription: `Ingreso visual en /login con ${USER_EMAIL} interceptando la respuesta real del backend de autenticación.`,
          expectedResult: 'POST /api/auth/login responde HTTP 200/201 con JWT válido y redirige fuera de /login.',
          actualResult: `HTTP ${loginRes.status()} recibido en ${latencyMs} ms con accessToken válido; sesión iniciada en UI.`,
          screenshotFile: shot,
          apiTrace: {
            method: 'POST',
            endpoint: '/api/auth/login',
            httpStatus: loginRes.status(),
            latencyMs,
            requestSummary: { email: USER_EMAIL, password: '********' },
            responseSummary: { hasAccessToken: true, role: loginJson?.data?.user?.role || 'STUDENT' },
          },
          frontendChecks: ['Formulario /login completado y enviado', 'Redirección automática al portal autenticado'],
        };
      });

      // PASO 2
      await runStep(2, 'Precondición en /profile y auditoría inicial de API', 'Backend + Frontend', async () => {
        const menuPerfil = page.locator('[data-sidebar="menu-button"]:has-text("Mi perfil")').first();
        if (await menuPerfil.isVisible().catch(() => false)) {
          if ((await menuPerfil.getAttribute('aria-expanded')) !== 'true') await menuPerfil.click();
        }

        const apiStart = Date.now();
        await page.goto('/profile');
        await expect(page).toHaveURL(/.*profile/);

        const skillsRes = await request.get(`${BASE_API_URL}/profile/me/skills`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const latencyMs = Date.now() - apiStart;
        expect(skillsRes.status()).toBe(200);
        const skillsBody = await skillsRes.json();
        const rawList: Array<{ name: string }> = Array.isArray(skillsBody?.data) ? skillsBody.data : [];
        const existingLower = new Set(rawList.map((s) => s.name.trim().toLowerCase()));

        const candidates = ['Terraform', 'Kubernetes', 'Ansible', 'Docker', 'Rust', 'GraphQL'];
        const missing = candidates.filter((c) => !existingLower.has(c.toLowerCase()));
        expect(missing.length).toBeGreaterThanOrEqual(2);
        targetSkills = [missing[0], missing[1]];

        const skillsSection = page.locator('section#skills');
        await skillsSection.scrollIntoViewIfNeeded();
        await expect(skillsSection).toBeVisible({ timeout: 10000 });
        for (const sk of targetSkills) {
          await expect(skillsSection).not.toContainText(sk);
        }
        await page.waitForTimeout(450);

        const shot = await captureStepShot(page, 'paso_02_perfil_inicial.png', 'Paso 2: Estado base de habilidades');
        return {
          actionDescription: `Navegación a /profile y consulta GET /api/profile/me/skills para comprobar que '${targetSkills[0]}' y '${targetSkills[1]}' no figuran aún en el perfil.`,
          expectedResult: `'${targetSkills[0]}' y '${targetSkills[1]}' ausentes en el JSON del backend y en la sección Habilidades.`,
          actualResult: `GET /api/profile/me/skills devolvió HTTP 200 con ${rawList.length} habilidades previas; ausencia confirmada en API y UI.`,
          screenshotFile: shot,
          apiTrace: {
            method: 'GET',
            endpoint: '/api/profile/me/skills',
            httpStatus: skillsRes.status(),
            latencyMs,
            responseSummary: { totalExistingSkills: rawList.length, verifiedAbsent: targetSkills },
          },
          frontendChecks: [
            'Sección #skills visible en /profile',
            `Chip '${targetSkills[0]}' ausente antes de registrar experiencia`,
            `Chip '${targetSkills[1]}' ausente antes de registrar experiencia`,
          ],
        };
      });

      // PASO 3
      await runStep(3, 'Completar formulario de nueva experiencia laboral', 'Frontend', async () => {
        const expDesc = `Diseño e implementación de infraestructura automatizada utilizando ${targetSkills[0]} y ${targetSkills[1]}.`;
        const btnAdd = page.locator('button:has-text("Añadir experiencia")').first();
        await btnAdd.scrollIntoViewIfNeeded();
        await btnAdd.click();

        const dialog = page.locator('role=dialog');
        await expect(dialog).toBeVisible({ timeout: 5000 });

        await typeReadable(dialog.locator('#work-experience-companyName'), COMPANY_NAME);
        await typeReadable(dialog.locator('#work-experience-position'), POSITION_NAME);

        const dateInput = dialog.locator('#work-experience-startDate');
        if ((await dateInput.getAttribute('type')) === 'date') {
          await dateInput.fill('2025-01-01');
        } else {
          await typeReadable(dateInput, '01/01/2025');
        }

        await dialog.locator('label[for="work-experience-isCurrent"]').click();
        await typeReadable(dialog.locator('#work-experience-description'), expDesc, 18);
        await page.waitForTimeout(550);

        const shot = await captureStepShot(page, 'paso_03_modal_formulario.png', 'Paso 3: Formulario completo');
        return {
          actionDescription: `Apertura del modal 'Añadir experiencia' y llenado de empresa ('${COMPANY_NAME}'), cargo ('${POSITION_NAME}') y descripción con '${targetSkills[0]}' y '${targetSkills[1]}'.`,
          expectedResult: 'El formulario acepta los datos y habilita el guardado.',
          actualResult: 'Modal completado limpiamente con las tecnologías objetivo.',
          screenshotFile: shot,
          frontendChecks: [
            `Empresa: '${COMPANY_NAME}'`,
            `Cargo: '${POSITION_NAME}'`,
            `Descripción incluye '${targetSkills[0]}' y '${targetSkills[1]}'`,
          ],
        };
      });

      // PASO 4
      await runStep(4, 'Guardado e intercepción en vivo (Backend POST + Sync)', 'Backend + Frontend', async () => {
        const dialog = page.locator('role=dialog');
        const btnSave = dialog.locator('button[type="submit"]:has-text("Guardar experiencia"), button[type="submit"]').first();

        const postStart = Date.now();
        const [postRes, refetchSkillsRes] = await Promise.all([
          page.waitForResponse(
            (r) => /\/api\/work-experiences\/?$/.test(r.url()) && r.request().method() === 'POST',
            { timeout: 25000 }
          ),
          page.waitForResponse(
            (r) => /\/api\/profile\/me\/skills\/?$/.test(r.url()) && r.request().method() === 'GET',
            { timeout: 25000 }
          ),
          btnSave.click(),
        ]);
        const latencyMs = Date.now() - postStart;
        expect([200, 201]).toContain(postRes.status());
        const postJson = await postRes.json();
        createdExpId = postJson?.data?.id || '';
        expect(createdExpId).toBeTruthy();

        expect(refetchSkillsRes.status()).toBe(200);
        const refetchJson = await refetchSkillsRes.json();
        const rawSkills = Array.isArray(refetchJson?.data) ? refetchJson.data : [];
        const updatedNames: string[] = rawSkills.map((s: { name: string }) => s.name);
        const updatedLower = new Set(updatedNames.map((n) => n.toLowerCase()));
        for (const sk of targetSkills) {
          expect(updatedLower.has(sk.toLowerCase())).toBe(true);
        }

        await expect(dialog).toBeHidden({ timeout: 10000 });
        await page.waitForTimeout(550);

        const shot = await captureStepShot(page, 'paso_04_guardado_api.png', 'Paso 4: Guardado HTTP 201 + Sync');
        return {
          actionDescription: 'Pulsación de Guardar experiencia interceptando POST /api/work-experiences y la reconsulta automática a /api/profile/me/skills.',
          expectedResult: `Backend crea registro (HTTP 201) y sincroniza '${targetSkills[0]}' y '${targetSkills[1]}'.`,
          actualResult: `POST /api/work-experiences -> HTTP ${postRes.status()} (${latencyMs} ms, id=${createdExpId}) y GET .../skills -> HTTP 200 con '${targetSkills.join("' y '")}'.`,
          screenshotFile: shot,
          apiTrace: {
            method: 'POST -> GET',
            endpoint: '/api/work-experiences  |  /api/profile/me/skills',
            httpStatus: postRes.status(),
            latencyMs,
            requestSummary: { companyName: COMPANY_NAME, position: POSITION_NAME, isCurrent: true },
            responseSummary: {
              createdExperienceId: createdExpId,
              syncedSkillsInProfileApi: targetSkills,
              totalSkillsNow: updatedNames.length,
            },
          },
          frontendChecks: [
            'Modal cerrado automáticamente tras guardado',
            'Refetch de habilidades ejecutado en segundo plano sin recargar página',
          ],
        };
      });

      // PASO 5
      await runStep(5, 'Verificación visual AC-08.1 SIN recargar la página', 'Frontend', async () => {
        const skillsSection = page.locator('section#skills');
        await skillsSection.scrollIntoViewIfNeeded();
        for (const sk of targetSkills) {
          const chip = skillsSection.locator('ul li', { hasText: sk }).first();
          await expect(chip).toBeVisible({ timeout: 10000 });
          await expect(chip.locator(`button[aria-label*="Quitar ${sk}"]`)).toHaveCount(0);
        }
        await page.waitForTimeout(650);

        const shot = await captureStepShot(page, 'paso_05_habilidades_sin_recarga.png', 'Paso 5: AC-08.1 sin F5');
        return {
          actionDescription: 'Desplazamiento inmediato a Habilidades (#skills) sin ejecutar recarga del navegador (sin F5).',
          expectedResult: `Los chips '${targetSkills[0]}' y '${targetSkills[1]}' aparecen al instante en el listado general del perfil.`,
          actualResult: `Ambos chips ('${targetSkills[0]}' y '${targetSkills[1]}') renderizados al instante en #skills sin F5 y vinculados sin botón X.`,
          screenshotFile: shot,
          frontendChecks: [
            `Chip '${targetSkills[0]}' visible en #skills SIN F5`,
            `Chip '${targetSkills[1]}' visible en #skills SIN F5`,
            'Chips vinculados correctamente sin botón X',
          ],
        };
      });

      // PASO 6
      await runStep(6, 'Confirmación de persistencia tras recargar página (F5)', 'Backend + Frontend', async () => {
        await page.reload({ waitUntil: 'networkidle' });
        const skillsSection = page.locator('section#skills');
        await skillsSection.scrollIntoViewIfNeeded();
        for (const sk of targetSkills) {
          await expect(skillsSection).toContainText(sk, { timeout: 10000 });
        }
        await expect(
          page.locator('section:has(h2:has-text("Experiencia laboral")), main').filter({ hasText: COMPANY_NAME }).first()
        ).toContainText(COMPANY_NAME);
        await page.waitForTimeout(550);

        const shot = await captureStepShot(page, 'paso_06_persistencia_f5.png', 'Paso 6: Persistencia tras F5');
        return {
          actionDescription: 'Recarga completa de /profile mediante page.reload() para verificar persistencia real en base de datos.',
          expectedResult: `La experiencia '${COMPANY_NAME}' y las habilidades '${targetSkills[0]}' y '${targetSkills[1]}' permanecen tras F5.`,
          actualResult: 'Datos recargados desde backend manteniendo intactos la experiencia y ambos chips en Habilidades.',
          screenshotFile: shot,
          frontendChecks: [
            `'${COMPANY_NAME}' persiste tras F5`,
            `'${targetSkills[0]}' y '${targetSkills[1]}' persisten tras F5`,
          ],
        };
      });

      // PASO 7
      await runStep(7, 'Limpieza automática de datos de prueba (DELETE UI + API)', 'Backend + Frontend', async () => {
        const expRegion = page.locator('section[aria-label="Experiencia laboral"]');
        await expRegion.scrollIntoViewIfNeeded();
        const btnDelete = page.locator(`button[aria-label="Eliminar ${POSITION_NAME}"]`).first();
        if (!(await btnDelete.isVisible())) {
          await expRegion.locator(`button:has-text("${COMPANY_NAME}")`).first().click();
          await page.waitForTimeout(300);
        }
        await btnDelete.scrollIntoViewIfNeeded();
        await btnDelete.click();

        const delDialog = page.locator('[role="alertdialog"], [role="dialog"]').first();
        await expect(delDialog).toBeVisible({ timeout: 5000 });
        const btnConfirm = delDialog.getByRole('button', { name: 'Eliminar', exact: true });

        const delStart = Date.now();
        const [delRes] = await Promise.all([
          page.waitForResponse(
            (r) => r.url().includes(`/api/work-experiences/${createdExpId}`) && r.request().method() === 'DELETE',
            { timeout: 20000 }
          ),
          btnConfirm.click(),
        ]);
        const latencyMs = Date.now() - delStart;
        expect([200, 204]).toContain(delRes.status());
        createdExpId = '';

        await expect(delDialog).toBeHidden({ timeout: 10000 });
        const skillsSection = page.locator('section#skills');
        await skillsSection.scrollIntoViewIfNeeded();
        for (const sk of targetSkills) {
          await expect(skillsSection).not.toContainText(sk, { timeout: 10000 });
        }
        await page.waitForTimeout(550);

        const shot = await captureStepShot(page, 'paso_07_limpieza_final.png', 'Paso 7: Estado restaurado');
        return {
          actionDescription: `Eliminación controlada de '${POSITION_NAME}' vía UI confirmando el modal e interceptando DELETE /api/work-experiences/{id}.`,
          expectedResult: 'Backend retorna HTTP 200/204, depura habilidades temporales y restaura la cuenta limpia.',
          actualResult: `DELETE -> HTTP ${delRes.status()} (${latencyMs} ms); '${targetSkills.join("' y '")}' depurados limpiamente.`,
          screenshotFile: shot,
          apiTrace: {
            method: 'DELETE',
            endpoint: '/api/work-experiences/{id}',
            httpStatus: delRes.status(),
            latencyMs,
          },
          frontendChecks: [
            `Experiencia '${COMPANY_NAME}' eliminada de la vista`,
            `'${targetSkills[0]}' y '${targetSkills[1]}' retirados dejando perfil limpio`,
          ],
        };
      });
    } catch (err) {
      overallStatus = 'FAIL';
      const errMsg = err instanceof Error ? err.message : String(err);
      const failShot = await captureStepShot(page, 'paso_fallo.png', 'Captura en punto de fallo').catch(() => '');
      steps.push({
        stepNumber: activeStep.current?.num ?? steps.length + 1,
        title: activeStep.current?.title ?? 'Error durante ejecución',
        layer: activeStep.current?.layer ?? 'Backend + Frontend',
        actionDescription: 'Ejecución interrumpida por error en validación o timeout.',
        expectedResult: 'Cumplimiento íntegro sin excepciones.',
        actualResult: errMsg.slice(0, 600),
        status: 'FAIL',
        durationMs: activeStep.current ? Date.now() - activeStep.current.start : 0,
        screenshotFile: failShot,
        frontendChecks: ['Ver captura adjunta para diagnóstico del fallo'],
      });
      throw err;
    } finally {
      if (createdExpId && authToken) {
        await request
          .delete(`${BASE_API_URL}/work-experiences/${createdExpId}`, {
            headers: { Authorization: `Bearer ${authToken}` },
          })
          .catch(() => {});
      }

      const summary = {
        testId: 'TC-AUTO-HU08-AC08-1',
        huCode: 'HU-08',
        huTitle: 'Sincronización de habilidades de experiencias con el perfil',
        acCode: 'AC-08.1',
        acDescription:
          'Dada una experiencia nueva con una habilidad reconocida que aún no figura en el perfil general, cuando el guardado finaliza correctamente, entonces la habilidad aparece en el listado general sin recargar la página.',
        deployUrl: BASE_URL,
        apiUrl: BASE_API_URL,
        account: USER_EMAIL,
        executedAt: new Date().toISOString(),
        totalDurationMs: Date.now() - suiteStart,
        overallStatus,
        testedSkills: targetSkills,
        steps,
      };
      fs.mkdirSync(RUN_DIR, { recursive: true });
      fs.writeFileSync(path.join(RUN_DIR, 'execution_result.json'), JSON.stringify(summary, null, 2), 'utf-8');
    }
  });
});
