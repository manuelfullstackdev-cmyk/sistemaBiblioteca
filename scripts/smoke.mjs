import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
let server = null;
if (!process.env.BASE_URL) {
  try {
    await fetch(base);
  } catch {
    server = spawn(process.execPath, ['scripts/serve.mjs'], { stdio: 'ignore' });
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        await fetch(base);
        break;
      } catch {
        /* esperando el servidor */
      }
    }
  }
}
process.on('exit', () => server?.kill());
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const executablePath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!executablePath) {
  console.error('[smoke] Chrome no encontrado. Defina CHROME_PATH.');
  process.exit(1);
}

const routes = [
  'circulacion',
  'catalogacion',
  'adquisiciones',
  'usuarios',
  'opac',
  'analiticas',
  'ill',
  'seriadas',
  'reservas_academicas',
  'repositorio',
  'conectores',
  'consorcio',
];

mkdirSync('shots', { recursive: true });
const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});

const report = { generatedAt: new Date().toISOString(), routes: [], errors: [], interactions: [] };

for (const route of routes) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  try {
    await page.goto(`${base}/#/${route}`, { waitUntil: 'networkidle0', timeout: 30_000 });
    await page.waitForSelector('.module-head-title', { timeout: 10_000 });
    await new Promise((resolve) => setTimeout(resolve, 350));
    const info = await page.evaluate(() => ({
      title: document.querySelector('.module-head-title')?.textContent?.trim() ?? '',
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      errorState: Boolean(document.querySelector('.state-block [data-action="retry"]')),
      kpis: document.querySelectorAll('.kpi-tile').length,
    }));
    await page.screenshot({ path: join('shots', `${route}.png`) });
    report.routes.push({ route, ...info, consoleErrors });
    if (consoleErrors.length) report.errors.push({ route, consoleErrors });
    if (info.errorState) report.errors.push({ route, error: 'error state rendered' });
  } catch (error) {
    report.errors.push({ route, error: String(error) });
  } finally {
    await context.close();
  }
}

// Interaction checks on a clean context.
{
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const consoleErrors = [];
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  try {
    await page.goto(`${base}/#/circulacion`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#circ-item-barcode');
    await page.select('#circ-patron-id', 'PAT-2026-119');
    await page.select('#circ-item-barcode', '312090051044');
    await page.click('[data-action="checkout"]');
    await page.waitForFunction(() => document.querySelectorAll('.toast').length > 0, { timeout: 5000 });
    const toast = await page.evaluate(() => document.querySelector('.toast-body')?.textContent?.trim() ?? '');
    report.interactions.push({ name: 'checkout disponible', toast });
    await page.screenshot({ path: 'shots/interaction-checkout.png' });

    await page.waitForSelector('[data-tab="holds"]', { timeout: 5000 });
    await page.click('[data-tab="holds"]');
    await page.waitForFunction(() => document.querySelector('#hold-form') !== null, { timeout: 5000 });
    report.interactions.push({ name: 'vista reservas', ok: true });

    await page.goto(`${base}/#/catalogacion`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-tab="bibframe"]', { timeout: 5000 });
    await page.click('[data-tab="bibframe"]');
    await page.waitForSelector('#turtle-panel', { timeout: 5000 });
    const turtle = await page.$eval('#turtle-panel', (element) => element.textContent ?? '');
    report.interactions.push({ name: 'bibframe turtle', ok: turtle.includes('bf:Work') });

    await page.goto(`${base}/#/opac`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#opac-query', { timeout: 5000 });
    await page.type('#opac-query', 'microservicios');
    await page.click('#opac-search-form button[type="submit"]');
    await new Promise((resolve) => setTimeout(resolve, 600));
    const results = await page.$$eval('.opac-card', (cards) => cards.length);
    report.interactions.push({ name: 'opac búsqueda', results });

    await page.goto(`${base}/#/analiticas`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#chart-trend', { timeout: 5000 });
    await new Promise((resolve) => setTimeout(resolve, 800));
    const canvases = await page.$$eval('canvas', (items) => items.length);
    report.interactions.push({ name: 'analiticas charts', canvases });

    await page.goto(`${base}/#/conectores`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#sip2-form', { timeout: 5000 });
    await page.click('#sip2-form button[type="submit"]');
    await new Promise((resolve) => setTimeout(resolve, 500));
    const response = await page.$eval('.code-panel', (element) => element.textContent ?? '');
    report.interactions.push({ name: 'sip2 exchange', ok: response.includes('|') });
  } catch (error) {
    report.errors.push({ route: 'interactions', error: String(error) });
  } finally {
    report.interactions.push({ name: 'consoleErrors', consoleErrors });
    await context.close();
  }
}

// Mobile viewport overflow checks.
const mobile = { width: 390, height: 844, routes: [] };
for (const route of ['circulacion', 'catalogacion', 'usuarios', 'opac', 'consorcio']) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${base}/#/${route}`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.module-head-title');
  await new Promise((resolve) => setTimeout(resolve, 300));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  mobile.routes.push({ route, overflow });
  await context.close();
}
report.mobile = mobile;

writeFileSync('tests/smoke-report.json', JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({
  routes: report.routes.map((route) => ({ route: route.route, ok: !route.consoleErrors.length && !route.errorState, overflow: route.overflow, kpis: route.kpis })),
  errors: report.errors,
  interactions: report.interactions,
  mobile: report.mobile,
}, null, 2));

await browser.close();
