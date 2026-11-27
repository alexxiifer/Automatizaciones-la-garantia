import { chromium } from '@playwright/test';
import { spawnSync } from 'child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

loadEnv({ path: path.join(__dirname, '.env'), quiet: true });

const EVIDENCIAS_ROOT = path.join(__dirname, 'evidencias');
const TEST_RESULTS_DIR = path.join(__dirname, 'test-results');

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getBoliviaTimestampFolder() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}_${map.hour}-${map.minute}-${map.second}`;
}

function formatDateLaPaz(iso) {
  return new Date(iso).toLocaleString('es-BO', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function findLatestVideo(dir) {
  if (!fs.existsSync(dir)) return null;
  let best = null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = findLatestVideo(full);
      if (sub && (!best || fs.statSync(sub).mtimeMs > fs.statSync(best).mtimeMs)) best = sub;
    } else if (entry.name.endsWith('.webm')) {
      if (!best || fs.statSync(full).mtimeMs > fs.statSync(best).mtimeMs) best = full;
    }
  }
  return best;
}

function askText(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askPasswordMasked(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);

    if (!stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question('', (ans) => {
        rl.close();
        resolve(ans);
      });
      return;
    }

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let password = '';

    const onData = (ch) => {
      const code = ch.charCodeAt(0);
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        resolve(password);
      } else if (code === 3) {
        stdin.setRawMode(false);
        process.exit(130);
      } else if (code === 8 || code === 127) {
        if (password.length > 0) {
          password = password.slice(0, -1);
          stdout.write('\b \b');
        }
      } else {
        password += ch;
        stdout.write('*');
      }
    };
    stdin.on('data', onData);
  });
}

async function resolveCredentials() {
  let email = process.env.UMSSY_EMAIL?.trim() || '';
  let password = process.env.UMSSY_PASSWORD || '';

  if (email && password) {
    console.log(`Usando credenciales desde entorno/.env para: ${email}`);
    return { email, password };
  }

  console.log('\nNo se encontró archivo .env con UMSSY_EMAIL y UMSSY_PASSWORD.');
  console.log('Ingresa las credenciales solo para esta corrida (no se guardan en ningún archivo):\n');
  if (!email) email = await askText('Correo de Estudiante UMSSY: ');
  if (!password) password = await askPasswordMasked('Contraseña (oculta): ');

  if (!email || !password) {
    console.error('\nError: Correo o contraseña vacíos. Abortando ejecución.');
    process.exit(1);
  }
  return { email, password };
}

function buildInteractiveHtml(data, videoFilename) {
  const isPass = data.overallStatus === 'PASS';
  const totalBackend = data.steps.filter((s) => s.apiTrace).length;
  const totalFeChecks = data.steps.reduce((acc, s) => acc + s.frontendChecks.length, 0);
  const saveStep = data.steps.find((s) => s.stepNumber === 4);
  const postLatency = saveStep?.apiTrace?.latencyMs ? `${saveStep.apiTrace.latencyMs} ms` : '-';

  const stepCards = data.steps
    .map((s) => {
      const badgeCls = s.layer.includes('Backend') ? 'badge-dual' : 'badge-fe';
      const stCls = s.status === 'PASS' ? 'status-pass' : 'status-fail';
      const checksHtml = s.frontendChecks.map((c) => `<li>${esc(c)}</li>`).join('');
      const apiHtml = s.apiTrace
        ? `
        <div class="api-box">
          <div class="api-head">
            <span class="http-pill">HTTP ${esc(s.apiTrace.httpStatus)}</span>
            <strong>${esc(s.apiTrace.method)}</strong>
            <code>${esc(s.apiTrace.endpoint)}</code>
            <span class="lat-pill">${esc(s.apiTrace.latencyMs)} ms</span>
          </div>
          ${
            s.apiTrace.requestSummary || s.apiTrace.responseSummary
              ? `<details class="json-det">
                  <summary>Ver payloads JSON capturados (Request / Response)</summary>
                  <pre>${esc(JSON.stringify({ request: s.apiTrace.requestSummary ?? null, response: s.apiTrace.responseSummary ?? null }, null, 2))}</pre>
                 </details>`
              : ''
          }
        </div>`
        : '';

      const shotHtml = s.screenshotFile
        ? `<img src="${esc(s.screenshotFile)}" alt="Captura ${esc(s.title)}" onclick="openLightbox('${esc(s.screenshotFile)}', 'Paso ${s.stepNumber}: ${esc(s.title)}')" />
           <span class="shot-hint">Clic para ampliar captura</span>`
        : '<span class="shot-hint">Sin captura disponible</span>';

      return `
      <article class="step-card" data-layer="${esc(s.layer)}">
        <div class="step-head">
          <div class="step-num">Paso ${s.stepNumber}</div>
          <div class="step-title-wrap">
            <h3>${esc(s.title)}</h3>
            <div class="step-meta">
              <span class="layer-pill ${badgeCls}">${esc(s.layer)}</span>
              <span>Duración: <strong>${(s.durationMs / 1000).toFixed(2)} s</strong></span>
            </div>
          </div>
          <div class="${stCls}">${esc(s.status)}</div>
        </div>
        <div class="step-body">
          <div class="step-info">
            <p><strong>Acción ejecutada:</strong> ${esc(s.actionDescription)}</p>
            <p><strong>Resultado esperado:</strong> ${esc(s.expectedResult)}</p>
            <p class="${s.status === 'PASS' ? 'res-ok' : 'res-fail'}"><strong>Resultado verificado:</strong> ${esc(s.actualResult)}</p>
            ${apiHtml}
            <div class="fe-box">
              <div class="fe-title">Validaciones Frontend (UI / DOM)</div>
              <ul>${checksHtml}</ul>
            </div>
          </div>
          <div class="step-shot">${shotHtml}</div>
        </div>
      </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Reporte Interactivo QA — ${esc(data.testId)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #f4f6f9; color: #1e293b; line-height: 1.45; }
  .wrap { max-width: 1120px; margin: 28px auto; padding: 0 20px 48px; }
  .hero { background: #ffffff; border: 1px solid #cbd5e1; border-left: 6px solid #2c3e50; border-radius: 6px; padding: 20px 24px; margin-bottom: 18px; }
  .hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
  .hero h1 { margin: 0; font-size: 20px; color: #2c3e50; }
  .hero .sub { margin: 5px 0 0; font-size: 13px; color: #475569; }
  .pill-ok { background: #eef6f0; color: #1f6e43; border: 1px solid #bbf7d0; font-weight: 700; font-size: 14px; padding: 8px 16px; border-radius: 5px; }
  .pill-fail { background: #fef2f2; color: #9b2c2c; border: 1px solid #fecaca; font-weight: 700; font-size: 14px; padding: 8px 16px; border-radius: 5px; }
  .ac-banner { margin-top: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 10px 14px; font-size: 13px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .kpi { background: #fff; border: 1px solid #d9e2ec; border-radius: 6px; padding: 14px 16px; }
  .kpi .v { font-size: 20px; font-weight: 700; color: #2c3e50; }
  .kpi .k { font-size: 12px; color: #64748b; margin-top: 3px; }
  .panel { background: #fff; border: 1px solid #d9e2ec; border-radius: 6px; padding: 18px 20px; margin-bottom: 18px; }
  .panel h2 { margin: 0 0 12px; font-size: 16px; color: #2c3e50; border-bottom: 2px solid #cbd5e1; padding-bottom: 6px; }
  .video-box video { width: 100%; max-height: 540px; border-radius: 5px; border: 1px solid #cbd5e1; background: #0f172a; }
  .actions-bar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  .filter-group { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn-filter { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 7px 14px; border-radius: 4px; font-family: Arial, sans-serif; font-size: 12.5px; font-weight: 700; cursor: pointer; }
  .btn-filter.active { background: #2c3e50; color: #fff; border-color: #2c3e50; }
  .btn-link { display: inline-block; text-decoration: none; background: #f1f5f9; color: #2c3e50; border: 1px solid #cbd5e1; padding: 7px 12px; border-radius: 4px; font-size: 12.5px; font-weight: 700; }
  .step-card { background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 14px; overflow: hidden; }
  .step-head { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
  .step-num { background: #2c3e50; color: #fff; font-weight: 700; font-size: 12px; padding: 5px 10px; border-radius: 4px; white-space: nowrap; }
  .step-title-wrap { flex: 1; }
  .step-title-wrap h3 { margin: 0; font-size: 14.5px; color: #1e293b; }
  .step-meta { display: flex; gap: 12px; font-size: 12px; color: #64748b; margin-top: 3px; align-items: center; }
  .layer-pill { padding: 2px 8px; border-radius: 3px; font-weight: 700; font-size: 11px; }
  .badge-dual { background: #e0f2fe; color: #075985; }
  .badge-fe { background: #f1f5f9; color: #334155; }
  .status-pass { background: #eef6f0; color: #1f6e43; font-weight: 700; font-size: 12.5px; padding: 5px 12px; border-radius: 4px; border: 1px solid #bbf7d0; }
  .status-fail { background: #fef2f2; color: #9b2c2c; font-weight: 700; font-size: 12.5px; padding: 5px 12px; border-radius: 4px; border: 1px solid #fecaca; }
  .step-body { display: grid; grid-template-columns: 1.25fr 0.95fr; gap: 18px; padding: 14px 16px; align-items: start; }
  @media (max-width: 820px) { .step-body { grid-template-columns: 1fr; } }
  .step-info p { margin: 0 0 8px; font-size: 13px; }
  .res-ok { color: #1f6e43; }
  .res-fail { color: #9b2c2c; }
  .api-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 5px; padding: 9px 12px; margin: 10px 0; }
  .api-head { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 12.5px; }
  .http-pill { background: #eef6f0; color: #1f6e43; font-weight: 700; padding: 2px 7px; border-radius: 3px; font-size: 11.5px; }
  .lat-pill { margin-left: auto; color: #475569; font-weight: 700; font-size: 11.5px; }
  .json-det { margin-top: 7px; font-size: 12px; }
  .json-det summary { cursor: pointer; color: #2c3e50; font-weight: 700; }
  .json-det pre { background: #1e293b; color: #e2e8f0; padding: 10px; border-radius: 4px; overflow-x: auto; font-size: 11.5px; margin: 6px 0 0; }
  .fe-box { background: #fafbfc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 9px 12px; margin-top: 8px; }
  .fe-title { font-size: 12px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; }
  .fe-box ul { margin: 0; padding-left: 18px; font-size: 12.5px; }
  .step-shot { text-align: center; }
  .step-shot img { width: 100%; border: 1px solid #cbd5e1; border-radius: 5px; cursor: zoom-in; display: block; }
  .shot-hint { display: block; margin-top: 4px; font-size: 11px; color: #64748b; }
  .lightbox { display: none; position: fixed; inset: 0; background: rgba(15, 23, 42, 0.88); z-index: 9999; align-items: center; justify-content: center; flex-direction: column; padding: 24px; }
  .lightbox.open { display: flex; }
  .lightbox img { max-width: 94vw; max-height: 84vh; border-radius: 6px; border: 2px solid #fff; }
  .lightbox-cap { color: #f8fafc; margin-top: 10px; font-size: 14px; font-weight: 700; }
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div class="hero-top">
      <div>
        <h1>${esc(data.testId)} — ${esc(data.huCode)}: ${esc(data.huTitle)}</h1>
        <p class="sub">Deploy: <strong>${esc(data.deployUrl)}</strong> · API: <strong>${esc(data.apiUrl)}</strong> · Cuenta: <strong>${esc(data.account)}</strong> · Ejecutado: <strong>${esc(formatDateLaPaz(data.executedAt))}</strong></p>
      </div>
      <div class="${isPass ? 'pill-ok' : 'pill-fail'}">RESULTADO: ${esc(data.overallStatus)} (${data.steps.filter((s) => s.status === 'PASS').length}/${data.steps.length} Pasos)</div>
    </div>
    <div class="ac-banner">
      <strong>Criterio Verificado (${esc(data.acCode)}):</strong> ${esc(data.acDescription)}<br>
      <strong>Habilidades validadas dinámicamente (ausentes al inicio y limpiadas al final):</strong> <code>${esc(data.testedSkills.join(', '))}</code>
    </div>
  </section>

  <section class="kpis">
    <div class="kpi"><div class="v" style="color:${isPass ? '#1f6e43' : '#9b2c2c'};">${esc(data.overallStatus)}</div><div class="k">Criterio ${esc(data.acCode)} validado FE + BE</div></div>
    <div class="kpi"><div class="v">${totalBackend} llamadas API</div><div class="k">Status HTTP + JSON verificados en vivo</div></div>
    <div class="kpi"><div class="v">${totalFeChecks} aserciones UI</div><div class="k">DOM sin recarga + tras F5 + limpieza</div></div>
    <div class="kpi"><div class="v">${esc(postLatency)}</div><div class="k">Latencia real guardado + sincronización</div></div>
    <div class="kpi"><div class="v">${(data.totalDurationMs / 1000).toFixed(1)} s</div><div class="k">Duración total ejecución</div></div>
  </section>

  ${
    videoFilename
      ? `<section class="panel video-box">
          <h2>Video Completo de Ejecución en Navegador Real</h2>
          <video controls preload="metadata">
            <source src="${esc(videoFilename)}" type="video/webm" />
            Tu navegador no soporta video WebM.
          </video>
        </section>`
      : ''
  }

  <section class="panel">
    <div class="actions-bar">
      <h2 style="margin:0;border:none;padding:0;">Detalle Paso a Paso (Backend + Frontend + Capturas)</h2>
      <div class="filter-group">
        <button class="btn-filter active" onclick="filterSteps('ALL', this)">Todos (${data.steps.length})</button>
        <button class="btn-filter" onclick="filterSteps('Backend + Frontend', this)">Backend + Frontend</button>
        <button class="btn-filter" onclick="filterSteps('Frontend', this)">Solo Frontend</button>
        <a class="btn-link" href="Reporte_Automatizado_HU08_AC08_1.pdf" target="_blank">Abrir Reporte PDF</a>
      </div>
    </div>
    ${stepCards}
  </section>
</div>

<div id="lb" class="lightbox" onclick="this.classList.remove('open')">
  <img id="lb-img" src="" alt="" />
  <div id="lb-cap" class="lightbox-cap"></div>
</div>

<script>
  function openLightbox(src, cap) {
    document.getElementById('lb-img').src = src;
    document.getElementById('lb-cap').textContent = cap;
    document.getElementById('lb').classList.add('open');
  }
  function filterSteps(layer, btn) {
    document.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.step-card').forEach(card => {
      card.style.display = (layer === 'ALL' || card.dataset.layer === layer) ? 'block' : 'none';
    });
  }
</script>
</body>
</html>`;
}

function buildPrintablePdfHtml(data, runDir, videoFilename) {
  const isPass = data.overallStatus === 'PASS';
  const apiRows = data.steps
    .filter((s) => s.apiTrace)
    .map(
      (s) => `
      <tr>
        <td style="text-align:center;font-weight:700;">Paso ${s.stepNumber}</td>
        <td style="font-weight:700;">${esc(s.apiTrace.method)}</td>
        <td><code>${esc(s.apiTrace.endpoint)}</code></td>
        <td style="text-align:center;color:#1f6e43;font-weight:700;background:#eef6f0;">${esc(s.apiTrace.httpStatus)}</td>
        <td style="text-align:center;">${esc(s.apiTrace.latencyMs)} ms</td>
        <td>${esc(s.actualResult)}</td>
      </tr>`
    )
    .join('');

  const stepBlocks = data.steps
    .map((s) => {
      const checks = s.frontendChecks.map((c) => `<li>${esc(c)}</li>`).join('');
      let imgTag = '<em style="color:#64748b;">Sin captura</em>';
      if (s.screenshotFile && fs.existsSync(path.join(runDir, s.screenshotFile))) {
        const b64 = fs.readFileSync(path.join(runDir, s.screenshotFile)).toString('base64');
        imgTag = `<img src="data:image/png;base64,${b64}" style="width:100%;max-height:1.9in;object-fit:contain;border:1px solid #cbd5e1;border-radius:3px;" />`;
      }
      return `
      <div class="step-block">
        <div class="sb-head">
          <span><strong>Paso ${s.stepNumber}:</strong> ${esc(s.title)}</span>
          <span class="sb-meta">${esc(s.layer)} · ${(s.durationMs / 1000).toFixed(2)} s · <strong style="color:${s.status === 'PASS' ? '#1f6e43' : '#9b2c2c'};">${esc(s.status)}</strong></span>
        </div>
        <div class="sb-grid">
          <div>
            <p><strong>Acción:</strong> ${esc(s.actionDescription)}</p>
            <p><strong>Esperado:</strong> ${esc(s.expectedResult)}</p>
            <p style="color:${s.status === 'PASS' ? '#1f6e43' : '#9b2c2c'};"><strong>Verificado:</strong> ${esc(s.actualResult)}</p>
            ${
              s.apiTrace
                ? `<p><strong>API Interceptada:</strong> <code>${esc(s.apiTrace.method)} ${esc(s.apiTrace.endpoint)}</code> &rarr; HTTP <strong>${esc(s.apiTrace.httpStatus)}</strong> (${esc(s.apiTrace.latencyMs)} ms)</p>`
                : ''
            }
            <ul class="sb-ul">${checks}</ul>
          </div>
          <div style="text-align:center;">${imgTag}</div>
        </div>
      </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  @page { size: letter portrait; margin: 0.45in 0.5in; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; font-size: 8.6pt; line-height: 1.38; }
  .hdr { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 5px solid #2c3e50; padding: 10px 14px; margin-bottom: 10px; }
  .hdr h1 { margin: 0; font-size: 13pt; color: #2c3e50; }
  .hdr p { margin: 3px 0 0; font-size: 8.2pt; color: #475569; }
  h2 { font-size: 10pt; color: #2c3e50; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 2px; margin: 12px 0 6px; page-break-after: avoid; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 7.8pt; }
  th { background: #f1f5f9; color: #2c3e50; text-align: left; padding: 5px 6px; border: 1px solid #cbd5e1; }
  td { padding: 4px 6px; border: 1px solid #d9e2ec; vertical-align: middle; }
  .k { background: #f8fafc; font-weight: 700; color: #2c3e50; width: 22%; }
  .step-block { border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 9px; page-break-inside: avoid; }
  .sb-head { background: #f1f5f9; padding: 5px 9px; border-bottom: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 8.3pt; color: #2c3e50; }
  .sb-meta { color: #475569; font-size: 7.8pt; }
  .sb-grid { display: grid; grid-template-columns: 1.35fr 0.85fr; gap: 10px; padding: 7px 9px; align-items: center; }
  .sb-grid p { margin: 0 0 4px; font-size: 7.8pt; }
  .sb-ul { margin: 3px 0 0 16px; padding: 0; font-size: 7.5pt; color: #334155; }
  code { font-family: Consolas, monospace; font-size: 7.5pt; background: #f1f5f9; padding: 1px 3px; border-radius: 2px; }
</style>
</head>
<body>
  <div class="hdr">
    <h1>REPORTE DE PRUEBA AUTOMATIZADA — ${esc(data.testId)} (${esc(data.huCode)} · ${esc(data.acCode)})</h1>
    <p>UMSSY (Deploy Staging) · Verificación Dual Backend + Frontend + Video · Grupo Rosemary</p>
  </div>

  <table>
    <tr><td class="k">Caso / Criterio</td><td><strong>${esc(data.huCode)} · ${esc(data.acCode)}:</strong> ${esc(data.acDescription)}</td></tr>
    <tr><td class="k">Deploy y API</td><td>${esc(data.deployUrl)} &nbsp;|&nbsp; ${esc(data.apiUrl)}</td></tr>
    <tr><td class="k">Cuenta Evaluada</td><td>${esc(data.account)} (Estudiante) · Habilidades probadas: <strong>${esc(data.testedSkills.join(', '))}</strong></td></tr>
    <tr><td class="k">Fecha y Duración</td><td>${esc(formatDateLaPaz(data.executedAt))} · Duración total: <strong>${(data.totalDurationMs / 1000).toFixed(2)} s</strong></td></tr>
    <tr><td class="k">Evidencias Adjuntas</td><td>Reporte Interactivo HTML + ${data.steps.length} capturas PNG${videoFilename ? ` + Video completo (${esc(videoFilename)})` : ''}</td></tr>
    <tr><td class="k">Veredicto Final</td><td style="background:${isPass ? '#eef6f0' : '#fef2f2'};color:${isPass ? '#1f6e43' : '#9b2c2c'};font-weight:700;">${isPass ? 'PASS — Cumple 100 % en Backend (API), Frontend sin recarga (no F5), Persistencia F5 y Limpieza final' : 'FAIL — Revisar paso marcado y captura adjunta'}</td></tr>
  </table>

  <h2>1. Trazabilidad de Peticiones Backend Interceptadas en Vivo</h2>
  <table>
    <thead><tr><th style="width:9%;text-align:center;">Paso</th><th style="width:11%;">Método</th><th style="width:27%;">Endpoint API</th><th style="width:8%;text-align:center;">HTTP</th><th style="width:10%;text-align:center;">Latencia</th><th>Resultado Verificado</th></tr></thead>
    <tbody>${apiRows}</tbody>
  </table>

  <h2>2. Registro Visual Paso a Paso (Evidencia Automatizada)</h2>
  ${stepBlocks}
</body>
</html>`;
}

async function generatePdfMultiplataforma(htmlContent, outPdfPath) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });
    await page.pdf({
      path: outPdfPath,
      format: 'Letter',
      printBackground: true,
      margin: { top: '0.45in', bottom: '0.45in', left: '0.5in', right: '0.5in' },
    });
  } finally {
    await browser.close();
  }
}

async function main() {
  const isHeadless = process.argv.includes('--headless');
  const { email, password } = await resolveCredentials();

  fs.mkdirSync(EVIDENCIAS_ROOT, { recursive: true });
  const stamp = getBoliviaTimestampFolder();
  const tempRunDir = path.join(EVIDENCIAS_ROOT, `${stamp}_RUNNING`);
  fs.mkdirSync(tempRunDir, { recursive: true });

  console.log(`\nIniciando prueba automatizada ${isHeadless ? '(headless)' : '(Chrome visible)'} para HU-08 AC-08.1...`);
  const pwArgs = ['playwright', 'test', 'tests/tc-auto-hu08-ac08-1.spec.ts', '--project=chromium'];
  if (!isHeadless) pwArgs.push('--headed');

  const pwRun = spawnSync('npx', pwArgs, {
    cwd: __dirname,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      UMSSY_EMAIL: email,
      UMSSY_PASSWORD: password,
      QA_RUN_DIR: tempRunDir,
      HEADED: isHeadless ? 'false' : 'true',
    },
  });

  const resultPath = path.join(tempRunDir, 'execution_result.json');
  if (!fs.existsSync(resultPath)) {
    console.error('No se generó execution_result.json.');
    process.exit(pwRun.status ?? 1);
  }

  const data = JSON.parse(fs.readFileSync(resultPath, 'utf-8'));

  let videoFilename = '';
  const latestVideo = findLatestVideo(TEST_RESULTS_DIR);
  if (latestVideo) {
    videoFilename = 'video_hu08_ac08_1.webm';
    fs.copyFileSync(latestVideo, path.join(tempRunDir, videoFilename));
  }

  const interactiveHtmlPath = path.join(tempRunDir, 'Reporte_Interactivo_HU08_AC08_1.html');
  fs.writeFileSync(interactiveHtmlPath, buildInteractiveHtml(data, videoFilename), 'utf-8');

  const pdfPath = path.join(tempRunDir, 'Reporte_Automatizado_HU08_AC08_1.pdf');
  await generatePdfMultiplataforma(buildPrintablePdfHtml(data, tempRunDir, videoFilename), pdfPath);

  const finalRunDir = path.join(EVIDENCIAS_ROOT, `${stamp}_${data.overallStatus}`);
  try {
    fs.renameSync(tempRunDir, finalRunDir);
  } catch {
    // Fallback si algún proceso mantiene handle breve en Windows
  }

  const savedDir = fs.existsSync(finalRunDir) ? finalRunDir : tempRunDir;
  console.log('\n==============================================================');
  console.log(`RESULTADO FINAL: ${data.overallStatus}`);
  console.log(`Carpeta de esta ejecución: ${savedDir}`);
  console.log(` - HTML Interactivo: ${path.join(savedDir, 'Reporte_Interactivo_HU08_AC08_1.html')}`);
  console.log(` - Reporte PDF:      ${path.join(savedDir, 'Reporte_Automatizado_HU08_AC08_1.pdf')}`);
  if (videoFilename) {
    console.log(` - Video completo:   ${path.join(savedDir, videoFilename)}`);
  }
  console.log(` - Capturas PNG:     ${path.join(savedDir, 'screenshots')}`);
  console.log('==============================================================\n');

  process.exit(pwRun.status ?? 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
