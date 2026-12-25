import { tasks, taskPath } from '../../src/pages/task-index';
import { featuredGuideIds } from '../../src/pages/guide-discovery';
import { expect, test } from '@playwright/test';
import { catalog } from '../../src/catalog/catalog';
import { scenarioCollections, collectionPath } from '../../src/pages/scenario-collection-data';
import { practicalGuides } from '../../src/pages/practical-guide-data';

test.beforeEach(async ({ page }) => {
  await page.route('**/_portal/config', route => route.fulfill({ json: {
    ...Object.fromEntries(catalog.filter(entry => entry.configUrlKey).map(entry => [entry.configUrlKey!, `https://${entry.providerId}.example.test/`])),
    projectName: 'Utilibre', publicPortalOrigin: 'https://utilibre.example.test', defaultLanguage: 'es',
    enabledServices: [...new Set(catalog.map(entry => entry.serviceId ?? entry.id))], listedServices: [],
    supportUrl: 'https://liberapay.com/mycelibre/donate', contactUrl: '', sourceCodeUrl: '',
  } }));
});

for (const language of ['en', 'es'] as const) test(language+' collections can be saved deliberately without replacing existing work', async ({ page }) => {
  for (const collection of scenarioCollections) {
    await page.goto(collectionPath(collection.id, language));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(collection.title[language]);
    await expect(page.locator('.collection-tools-list > li')).toHaveCount(collection.tools.length);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://utilibre.example.test' + collectionPath(collection.id, language));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const before = await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'));
    await page.locator('header.page-header a[href*="#collection="]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.toolkit-shared')).toContainText(collection.title[language]);
    expect(await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBe(before);
    await page.getByRole('button', { name: language === 'es' ? 'Guardar una copia en mis colecciones' : 'Save a copy to my collections', exact: true }).click();
    await expect(page.getByRole('status')).toContainText(language === 'es' ? 'Selección guardada' : 'Selection saved');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('portal.toolkits.v1')!));
    const previous = before ? JSON.parse(before).collections : null;
    if (previous) expect(saved.collections.slice(0, -1)).toEqual(previous);
    expect(saved.collections.at(-1).tools).toEqual(collection.tools.map(tool => tool.id));
  }
});

test('guide search stays local and sample downloads preserve the guide', async ({ page }) => {
  await page.goto('/es/guias');
  await expect(page.locator('.guide-featured-list li')).toHaveCount(featuredGuideIds.length);
  await page.evaluate(() => document.fonts.ready);
  const requests: string[] = []; page.on('request', request => requests.push(request.url()));
  const input = page.getByLabel('Buscá una guía');
  await input.fill('escáner');
  await expect(page.locator('.guide-index li:visible')).toHaveCount(1);
  await expect(page.locator('.guide-index li:visible')).toHaveAttribute('data-guide-id', 'scan');
  await input.fill('nothingmatchesxyz');
  await expect(page.getByRole('status')).toContainText('Sin resultados');
  await page.getByRole('button', { name: 'Borrar búsqueda' }).click();
  await expect(input).toBeFocused();
  await expect(page.locator('.guide-index li:visible')).toHaveCount(practicalGuides.length);
  expect(requests).toEqual([]); expect(new URL(page.url()).search).toBe('');
  await page.locator('.guide-featured-list a').first().click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#practice a[download]').first().click()]);
  expect(download.suggestedFilename()).toBe('scan-es.pdf'); expect(await download.failure()).toBeNull();
  await expect(page.locator('#steps')).toContainText('Paso a paso');
  await expect(page.locator('.guide-actions a').first()).toHaveAttribute('target', '_blank');
  await page.getByRole('navigation', { name: 'Elegir idioma' }).getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/guides\/scanned-documents$/);
  await expect(page.locator('#practice')).toContainText('Start with the example');
});

test('copy fallback and voluntary support need neither tracking nor funding pressure', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }));
  await page.goto('/en/collections/study-and-presentations');
  await expect(page.getByLabel('Collection link', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Copy this page’s link' }).click();
  await expect(page.getByLabel('Collection link', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Collection link', { exact: true })).toHaveValue('https://utilibre.example.test/en/collections/study-and-presentations');
  await expect(page.getByLabel('Collection link', { exact: true })).toBeFocused();
  for (const path of ['/en/support', '/es/apoyar']) {
    await page.goto(path);
    await expect(page.locator('.funding-details')).not.toHaveAttribute('open');
    await expect(page.locator('main')).not.toContainText('$0');
    await expect(page.locator('.hero-lead')).toContainText(path.startsWith('/es') ? 'proyecto voluntario' : 'voluntary project');
    await page.locator('.funding-details summary').click();
    await expect(page.locator('#funding')).toContainText('$300');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test('document journeys offer private failure reporting without sending task state', async ({ page, context }) => {
  for (const path of ['/es/colecciones/documentos-y-tramites', '/en/collections/documents-and-applications', '/es/guias/preparar-imagen', '/en/guides/file-transfer', '/en/pdf-tools']) {
    await page.goto(path);
    const report = page.locator('#problem-report');
    await expect(report.getByRole('link')).toHaveAttribute('href', 'https://liberaforms.example.test/feedback');
    await expect(report.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
  const requests: { url: string; method: string; referer: string | undefined }[] = [];
  await context.route('https://liberaforms.example.test/**', route => {
    requests.push({ url: route.request().url(), method: route.request().method(), referer: route.request().headers().referer });
    return route.fulfill({ contentType: 'text/html', body: '<title>Controlled feedback destination</title>' });
  });
  const popup = context.waitForEvent('page');
  await page.locator('#problem-report a').click();
  await (await popup).waitForLoadState();
  expect(requests).toEqual([{ url: 'https://liberaforms.example.test/feedback', method: 'GET', referer: undefined }]);
  await expect(page).toHaveURL(/\/en\/pdf-tools$/);
});

test('quick actions stay local, respect editing and expose the destination', async ({ page }) => {
  await page.goto('/es/');
  const trigger = page.getByRole('button', { name: /Acceso rápido/ });
  await expect(trigger).toBeVisible();
  const url = page.url();
  const requests: string[] = [];
  page.on('request', r => { if (['document', 'fetch', 'xhr'].includes(r.resourceType())) requests.push(r.url()); });
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('searchbox');
  await expect(input).toBeFocused();
  await input.fill('unir pdf');
  const merge = dialog.getByRole('link').first();
  await expect(merge).toHaveAttribute('href', /\/merge-pdf.html$/);
  await expect(merge).toContainText('LOCAL');
  await input.press('ArrowDown');
  await expect(merge).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.keyboard.press('/');
  await expect(input).toHaveValue('');
  await input.fill('dividir cuenta');
  await expect(dialog.getByRole('link').first()).toContainText('Spliit');
  expect(requests).toEqual([]);
  expect(page.url()).toBe(url);
  await dialog.getByRole('checkbox').uncheck();
  await page.keyboard.press('Escape');
  await page.keyboard.press('/');
  await expect(dialog).toBeHidden();
  await trigger.click();
  await expect(input).toBeFocused();
  await dialog.getByRole('checkbox').check();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.locator('#catalog-query').press('/');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#catalog-query')).toHaveValue('/');
});

for (const lang of ['en','es'] as const) test(lang+' task pages launch the selected tool without attaching a user file', async ({ page }) => {
  for (const task of tasks) {
    await page.goto(taskPath(task,lang));
    await expect(page.locator('h1')).toHaveText(task.title[lang]);
    await expect(page.locator('.task-download')).toContainText('MB');
    if (task.id === 'convert') {
      await expect(page.locator('.task-download')).toContainText('22 MB');
      await expect(page.locator('.task-download')).toContainText(lang === 'es' ? 'JPEG a PNG' : 'JPEG to PNG');
      await expect(page.locator('main')).toContainText(lang === 'es' ? '25 de diciembre de 2026' : '25 December 2026');
      await expect(page.locator('main')).toContainText('Pandoc');
      await expect(page.locator('main')).toContainText('FFmpeg');
    }
    const button = page.locator('.task-launch');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('rel','noopener noreferrer');
    const href = new URL((await button.getAttribute('href'))!);
    expect(href.protocol).toBe('https:');
    if (task.tool === 'bentopdf') expect(href.pathname).toBe((lang === 'es' ? '/es/' : '/') + task.id+'-pdf.html');
    if (task.id === 'image') expect(href.pathname).toBe('/image-generic/compress');
    if (task.id !== 'qr') {
      const [download] = await Promise.all([page.waitForEvent('download'),page.locator('main a[download]').first().click()]);
      expect(await download.failure()).toBeNull();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

for(const language of ['en','es'])test(language+' keyboard actions preserve exact targets and expose warnings before Enter',async({page})=>{
  const es=language==='es';
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/'+language+'/');
  await page.locator('.open-task-finder').click();
  const field=page.locator('#task-input');
  const first=page.locator('dialog[open] a').first();
  for(const [query,path] of [['merge PDF files','merge'],['reduce PDF size','compress'],['split pdf','split'],['ocr pdf','ocr'],
    ['unir archivos PDF','merge'],['reducir el tamaño de un PDF','compress'],['dividir pdf','split']] as const){
    await field.fill(query);
    await expect(first).toHaveAttribute('href',new RegExp((es?'/es/':'/')+path+'-pdf[.]html$'));
    await field.press('ArrowDown');
    await expect(first).toBeFocused();
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  for(const [query,warning] of [['ntfy',es?'leer y publicar':'read and publish'],['wbo','SVG']] as const){
    await field.fill(query);
    await field.press('Enter');
    await expect(first).toBeFocused();
    await expect(first.locator('.task-caution')).toBeVisible();
    await expect(first).toHaveAccessibleName(new RegExp(warning));
    expect(await page.locator('dialog[open]').evaluate(d=>d.scrollWidth-d.clientWidth)).toBeLessThanOrEqual(1);
  }
});
