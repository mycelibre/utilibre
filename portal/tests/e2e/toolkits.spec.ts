import { test, expect } from '@playwright/test';
test('collection heading is separated from its selector in both languages', async ({ page }) => {
  for (const path of ['/en/my-utilibre', '/es/mi-utilibre']) {
    await page.goto(path);
    await page.locator('#toolkit-collection').waitFor();
    for (const fontSize of ['100%', '200%']) {
      await page.evaluate(size => { document.documentElement.style.fontSize = size; }, fontSize);
      const spacing = await page.evaluate(() => {
        const selector = document.querySelector('#toolkit-collection')!.getBoundingClientRect();
        const heading = document.querySelector('.toolkit-workspace > h2')!.getBoundingClientRect();
        return { gap: heading.top - selector.bottom, minimum: parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5, overflow: document.documentElement.scrollWidth - innerWidth };
      });
      expect(spacing.gap).toBeGreaterThanOrEqual(spacing.minimum - 1);
      if (fontSize === '100%') expect(spacing.overflow).toBeLessThanOrEqual(1);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  }
});
test('local selections, keyboard order, export/import, preview and scoped reset', async ({ page, browser }) => {
  await page.goto('/en/my-utilibre');
  await page.getByLabel('Choose a tool to pin').selectOption('drawio'); await page.getByRole('button', { name: 'Pin tool', exact: true }).click();
  await page.getByLabel('Choose a tool to pin').selectOption('rawgraphs'); await page.getByRole('button', { name: 'Pin tool', exact: true }).click();
  const up = page.locator('[data-tool-id="rawgraphs"] button[data-direction="-1"]'); await up.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.toolkit-list li').first()).toHaveAttribute('data-tool-id', 'rawgraphs');
  await page.getByText('Manage collections', { exact: true }).click();
  await page.getByLabel('Collection name').fill('Workshop <img src=x onerror=alert(1)>'); await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.getByLabel('Collection name')).toBeFocused();
  await expect(page.locator('.toolkit-list img')).toHaveCount(0);
  await page.getByText('Back up, import or reset collections', { exact: true }).click();
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export all collections' }).click(); const file = await event;
  await page.getByText('Share this collection', { exact: true }).click();
  const link = await page.getByLabel('Collection link', { exact: true }).inputValue();
  const other = await browser.newContext(); const recipient = await other.newPage(); await recipient.goto(link);
  await expect(recipient.getByRole('heading', { name: 'Shared collection preview' })).toBeVisible();
  expect(await recipient.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBeNull();
  await recipient.getByRole('button', { name: 'Save a copy to my collections' }).click();
  expect(JSON.parse((await recipient.evaluate(() => localStorage.getItem('portal.toolkits.v1')))! ).collections).toHaveLength(2);
  await other.close();
  await page.evaluate(() => localStorage.setItem('document-example', 'untouched'));
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Reset only toolkit preferences' }).click();
  expect(await page.evaluate(() => localStorage.getItem('document-example'))).toBe('untouched');
  await page.getByLabel('Import collections').setInputFiles(await file.path() as string);
  await page.getByRole('button', { name: 'Import and replace collections' }).click();
  await expect(page.locator('.toolkit-list li').first()).toHaveAttribute('data-tool-id', 'rawgraphs');
  await page.reload(); await expect(page.locator('.toolkit-list li')).toHaveCount(2);
  await page.getByText('Back up, import or reset collections', { exact: true }).click();
  const before = await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'));
  await page.getByLabel('Import collections').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":999}') });
  await page.getByRole('button', { name: 'Import and replace collections' }).click(); await expect(page.getByRole('status')).toContainText('Import rejected');
  expect(await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBe(before);
});
test('collection management preserves keyboard position', async ({ page }) => {
  await page.goto('/en/my-utilibre');
  await page.getByText('Manage collections', { exact: true }).click();
  await page.getByRole('button', { name: 'Create another collection' }).click();
  await expect(page.getByLabel('Collection name')).toBeFocused();
  await page.getByRole('button', { name: 'Use as starting collection' }).click();
  await expect(page.locator('#toolkit-collection')).toBeFocused();
  page.on('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Delete this collection' }).click();
  await expect(page.locator('#toolkit-collection')).toBeFocused();
});
test('blocked storage and malformed share are explicit', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked'); } }); });
  await page.goto('/es/mi-utilibre#collection=invalid');
  await expect(page.getByRole('heading', { name: 'Colección compartida inválida' })).toBeVisible();
  await page.getByLabel('Elegí una herramienta para fijar').selectOption('drawio'); await page.getByRole('button', { name: 'Fijar herramienta', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('No se guardó');
  await page.getByText('Respaldar, importar o restablecer colecciones', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Exportar todas las colecciones' })).toBeEnabled();
});
test('tool picker searches ordinary task words and handles no matches', async ({ page }) => {
  await page.goto('/es/mi-utilibre');
  await page.getByLabel('Buscá una herramienta').fill('pdf');
  await expect(page.locator('#toolkit-add option').first()).toHaveAttribute('value', 'bentopdf');
  await page.getByLabel('Buscá una herramienta').fill('quitar fondo');
  await expect(page.locator('#toolkit-add option').first()).toHaveAttribute('value', 'omni-background');
  await expect(page.getByText('1 herramienta para elegir.', { exact: true })).toBeVisible();
  await page.getByLabel('Buscá una herramienta').fill('nothingmatchesxyz');
  await expect(page.locator('#toolkit-add')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Fijar herramienta', exact: true })).toBeDisabled();
  await expect(page.getByText('Sin resultados. Probá otra palabra o borrá la búsqueda.')).toBeVisible();
  await page.getByLabel('Buscá una herramienta').fill('PDF');
  await page.getByRole('button', { name: 'Fijar herramienta', exact: true }).click();
  await expect(page.locator('[data-tool-id="bentopdf"]')).toBeVisible();
});

test('two tabs preserve a parallel pin and rename and refuse a stale reset',async({page,context})=>{
  const path='/en/my-utilibre';
  const pin=async(p:typeof page,id:string)=>{
    await p.getByLabel('Choose a tool to pin').selectOption(id);
    await p.getByRole('button',{name:'Pin tool',exact:true}).click();
    await expect(p.getByRole('status')).toContainText('Selection saved');
  };
  await page.goto(path);
  await pin(page,'drawio');
  const other=await context.newPage();
  await other.goto(path);
  await pin(other,'bentopdf');
  await page.getByText('Manage collections',{exact:true}).click();
  await page.getByLabel('Collection name (up to 80 characters)').fill('Workshop');
  await page.getByRole('button',{name:'Rename',exact:true}).click();
  await expect(page.locator('.toolkit-list li')).toHaveCount(2);
  await other.getByText('Back up, import or reset collections',{exact:true}).click();
  other.on('dialog',d=>d.accept());
  await other.getByRole('button',{name:'Reset only toolkit preferences'}).click();
  await expect(other.getByRole('status')).toContainText('Another tab');
  await other.reload();
  await expect(other.locator('.toolkit-workspace > h2')).toContainText('Workshop');
  await expect(other.locator('[data-tool-id="bentopdf"]')).toBeVisible();
  await other.close();
});
for (const raw of ['{"version":3}', '{',''])test('preserves unreadable toolkit bytes '+raw.length,async({page})=>{
  await page.addInitScript(text=>localStorage.setItem('portal.toolkits.v1',text),raw);
  await page.goto('/en/my-utilibre');
  const rescue=page.getByRole('button',{name:'Download original data'});
  const [file]=await Promise.all([page.waitForEvent('download'),rescue.click()]);
  expect(await (await import('node:fs/promises')).readFile(await file.path(),'utf8')).toBe(raw);
  await page.getByRole('button',{name:'Pin tool',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Not saved');
  expect(await page.evaluate(()=>localStorage.getItem('portal.toolkits.v1'))).toBe(raw);
});

test('a concurrent rename followed by two independent additions keeps every pin',async({page,context})=>{
  const pin=async(p:typeof page,id:string)=>{
    await p.getByLabel('Choose a tool to pin').selectOption(id);
    await p.getByRole('button',{name:'Pin tool',exact:true}).click();
  };
  await page.goto('/en/my-utilibre');
  await pin(page,'drawio');
  await expect(page.getByRole('status')).toContainText('Selection saved');
  const other=await context.newPage();
  await other.goto('/en/my-utilibre');
  await expect(other.locator('[data-tool-id="drawio"]')).toBeVisible();
  await page.getByText('Manage collections',{exact:true}).click();
  await page.getByLabel('Collection name (up to 80 characters)').fill('Seminar');
  await page.getByRole('button',{name:'Rename',exact:true}).click();
  await Promise.all([pin(other,'bentopdf'),pin(page,'rawgraphs')]);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('portal.toolkits.v1')!).collections[0].tools.length)).toBe(3);
  await other.reload();
  await expect(other.locator('.toolkit-workspace > h2')).toContainText('Seminar');
  await expect(other.locator('.toolkit-list li')).toHaveCount(3);
  await other.close();
});
for(const name of ['QuotaExceededError','SecurityError'])test('write failure keeps the last saved bytes '+name,async({page})=>{
  await page.goto('/en/my-utilibre');
  await page.getByLabel('Choose a tool to pin').selectOption('drawio');
  await page.getByRole('button',{name:'Pin tool',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Selection saved');
  const saved=await page.evaluate(code=>{
    const old=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='portal.toolkits.v1')throw new DOMException('Denied',code);
      old.call(this,key,value);
    };
    return localStorage.getItem('portal.toolkits.v1');
  },name);
  await page.getByLabel('Choose a tool to pin').selectOption('bentopdf');
  await page.getByRole('button',{name:'Pin tool',exact:true}).click();
  await expect(page.getByRole('status')).toContainText(name==='SecurityError'?'Storage is blocked':'Storage is full');
  expect(await page.evaluate(()=>localStorage.getItem('portal.toolkits.v1'))).toBe(saved);
});
