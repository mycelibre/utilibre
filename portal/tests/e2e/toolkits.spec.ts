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
  await expect(recipient.getByRole('status')).toContainText('Selection saved');
  expect(JSON.parse((await recipient.evaluate(() => localStorage.getItem('portal.toolkits.v1')))! ).collections).toHaveLength(2);
  await other.close();
  await page.evaluate(() => localStorage.setItem('document-example', 'untouched'));
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Reset only toolkit preferences' }).click();
  await expect(page.getByRole('status')).toContainText('Toolkit preferences removed');
  expect(await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('document-example'))).toBe('untouched');
  await page.getByLabel('Import collections').setInputFiles(await file.path() as string);
  await page.getByRole('button', { name: 'Import and replace collections' }).click();
  await expect(page.locator('.toolkit-list li').first()).toHaveAttribute('data-tool-id', 'rawgraphs');
  await expect(page.getByRole('status')).toContainText('Selection saved');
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

test('reset and re-creation cannot inherit a stale name, even with identical pins',async({page,context})=>{
  const pin=async()=>{
    await page.getByLabel('Choose a tool to pin').selectOption('drawio');
    await page.getByRole('button',{name:'Pin tool',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('Selection saved');
  };
  await page.goto('/en/my-utilibre');
  await pin();
  const stale=await context.newPage();
  await stale.goto('/en/my-utilibre');
  await stale.getByText('Manage collections',{exact:true}).click();
  await stale.getByLabel('Collection name').fill('Old group');
  page.on('dialog',d=>d.accept());
  await page.getByText('Back up, import or reset collections',{exact:true}).click();
  await page.getByRole('button',{name:'Reset only toolkit preferences'}).click();
  await expect(page.locator('.toolkit-list li')).toHaveCount(0);
  await pin();
  const fresh=await page.evaluate(()=>localStorage.getItem('portal.toolkits.v1'));
  await stale.getByRole('button',{name:'Rename',exact:true}).click();
  await expect(stale.getByRole('status')).toContainText('Another tab changed',{timeout:2000});
  expect(await page.evaluate(()=>localStorage.getItem('portal.toolkits.v1'))).toBe(fresh);
  await stale.close();
});

for (const mode of ['uncoordinated','denied reads'])test('preserves local bytes on '+mode,async({page})=>{
  await page.addInitScript(reason=>{
    localStorage.setItem('portal.toolkits.v1','{"version":22}');
    if(reason==='uncoordinated')Object.defineProperty(navigator,'locks',{value:undefined});
    else {
      const get=Storage.prototype.getItem;
      Storage.prototype.getItem=function(key){
        if(key==='portal.toolkits.v1')throw new DOMException('Denied','SecurityError');
        return get.call(this,key);
      };
    }
  },mode);
  await page.goto('/en/my-utilibre');
  await page.getByRole('button',{name:'Pin tool',exact:true}).click();
  await expect(page.getByRole('status')).toContainText(mode==='uncoordinated'?'cannot coordinate tabs':'Storage is blocked');
  expect(await page.evaluate(()=>localStorage['portal.toolkits.v1'])).toBe('{"version":22}');
});

test('stale remove, reorder, import and reset cannot overwrite another tab',async({page,context})=>{
  const key='portal.toolkits.v1';
  const original=JSON.stringify({version:1,language:'en',start:'default',collections:[
    {id:'default',label:'Sample',tools:['drawio','vert']}
  ]});
  await page.goto('/en/my-utilibre');
  await expect(page.locator('#toolkit-add')).toBeVisible();
  await page.evaluate(({key,original})=>localStorage.setItem(key,original),{key,original});
  await page.reload();
  const other=await context.newPage();
  await other.goto('/en/my-utilibre');
  await expect(page.locator('.toolkit-list li')).toHaveCount(2);
  await other.getByLabel('Choose a tool to pin').selectOption('bentopdf');
  await other.getByRole('button',{name:'Pin tool',exact:true}).click();
  await expect(other.getByRole('status')).toContainText('Selection saved');
  const bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
  const updated=await bytes();
  expect(updated).not.toBe(original);
  page.on('dialog',d=>d.accept());
  const rejected=async()=>{
    await expect(page.getByRole('status')).toContainText('Another tab changed');
    await page.evaluate(()=>navigator.locks.request('portal.toolkits.v1',()=>{}));
    expect(await bytes()).toBe(updated);
  };
  await page.locator('[data-tool-id="vert"] button[data-direction="-1"]').click();
  await rejected();
  await page.locator('[data-tool-id="drawio"]').getByRole('button',{name:/Unpin/}).click();
  await rejected();
  await page.getByText('Back up, import or reset collections',{exact:true}).click();
  await page.getByLabel('Import collections').setInputFiles({name:'fiction.json',mimeType:'application/json',buffer:Buffer.from(original)});
  await page.getByRole('button',{name:'Import and replace collections'}).click();
  await rejected();
  await page.getByRole('button',{name:'Reset only toolkit preferences'}).click();
  await rejected();
  await other.close();
});

test('a concurrent shared preview and starting selection preserve each other',async({page,context})=>{
  const key='portal.toolkits.v1';
  const share=Buffer.from(JSON.stringify({version:1,language:'en',collection:{label:'Example',tools:['vert']}})).toString('base64url');
  await page.goto('/en/my-utilibre');
  await page.getByText('Manage collections',{exact:true}).click();
  await page.getByRole('button',{name:'Create another collection'}).click();
  await expect(page.getByRole('status')).toContainText('Selection saved');
  const other=await context.newPage();
  await other.goto('/en/my-utilibre#collection='+share);
  await expect(other.locator('#toolkit-collection option')).toHaveCount(2);
  const start=await page.locator('#toolkit-collection').inputValue();
  const button=page.getByRole('button',{name:'Use as starting collection'});
  if(!await button.isVisible())await page.getByText('Manage collections',{exact:true}).click();
  await Promise.all([button.click(),other.getByRole('button',{name:'Save a copy to my collections'}).click()]);
  await expect.poll(()=>page.evaluate(k=>{
    const v=JSON.parse(localStorage.getItem(k)!);
    return [v.start,v.collections.length,v.collections.at(-1).tools];
  },key)).toEqual([start,3,['vert']]);
  await other.close();
});

for(const lang of ['en','es'])test(lang+' queues two pins behind a remote write and exports the committed state',async({page,context})=>{
  const second=await context.newPage();
  const path=lang==='en'?'/en/my-utilibre':'/es/mi-utilibre';
  await page.goto(path);
  await second.goto(path);
  const pin=async(tab:typeof page,id:string)=>{
    await tab.locator('#toolkit-add').selectOption(id);
    await tab.getByRole('button',{name:lang==='en'?'Pin tool':'Fijar herramienta',exact:true}).click();
  };
  const ids=(tab:typeof page)=>tab.evaluate(()=>JSON.parse(localStorage.getItem('portal.toolkits.v1')||'null')?.collections[0].tools);
  await pin(second,'vert');
  await expect.poll(()=>ids(second)).toEqual(['vert']);
  await second.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('portal.toolkits.v1',()=>new Promise<void>(release=>{
      window.addEventListener('release-test',()=>release(),{once:true});
      ready();
    }));
  }));
  await pin(page,'drawio');
  await pin(page,'bentopdf');
  await expect.poll(()=>page.evaluate(async()=>(await navigator.locks.query()).pending?.length)).toBe(2);
  await second.evaluate(()=>window.dispatchEvent(new Event('release-test')));
  const expected=['vert','drawio','bentopdf'];
  await expect.poll(()=>ids(second)).toEqual(expected);
  await page.locator('.toolkit-portability summary').click();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:lang==='en'?'Export all collections':'Exportar todas las colecciones'}).click();
  const {readFile}=await import('node:fs/promises');
  const data=JSON.parse(await readFile(await (await downloaded).path(),'utf8'));
  expect(data.collections[0].tools).toEqual(expected);
});

for (const language of ['es', 'en'] as const) {
  test(`${language} offers recovery for a shared retired tool without reintroducing it in the picker`, async ({ page }) => {
    const es = language === 'es';
    const collection = { label: 'Archive', tools: ['grist', 'actual', 'unknown-example'] };
    const shared = Buffer.from(JSON.stringify({ version: 1, language, collection })).toString('base64url');
    const storage = () => page.evaluate(() => localStorage.getItem('portal.toolkits.v1'));
    await page.goto((es ? '/es/mi-utilibre' : '/en/my-utilibre') + '#collection=' + shared);
    const preview = page.locator('.toolkit-shared [data-tool-id="grist"]');
    await expect(preview).toContainText(es ? 'Servicio retirado' : 'Service retired');
    await expect(preview).toContainText('.grist');
    await expect(preview.locator('a')).toHaveCount(0);
    expect(await storage()).toBeNull();

    const picker = page.locator('#toolkit-add');
    await expect(picker.locator('option[value="grist"]')).toHaveCount(0);
    await expect(picker.locator('option[value="actual"]')).toHaveCount(1);
    await page.locator('.toolkit-add input').fill('grist');
    await expect(picker.locator('option[value="grist"]')).toHaveCount(0);
    await page.getByRole('button', { name: es ? 'Guardar una copia en mis colecciones' : 'Save a copy to my collections' }).click();
    const saved = page.locator('.toolkit-workspace [data-tool-id="grist"]');
    await expect(saved).toContainText('admin@utilibre.org');
    await expect(saved.locator('a')).toHaveCount(0);
    await expect.poll(async () => JSON.parse((await storage()) ?? '{}').collections?.at(-1)?.tools).toEqual(collection.tools);
    await page.locator('.toolkit-portability summary').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: es ? 'Exportar todas las colecciones' : 'Export all collections' }).click(),
    ]);
    const stream = await download.createReadStream();
    let data = '';
    stream.setEncoding('utf8');
    for await (const chunk of stream) data += chunk;
    expect(JSON.parse(data).collections.at(-1).tools).toEqual(collection.tools);

    await saved.getByRole('button', { name: es ? /Quitar/ : /Unpin/ }).click();
    await expect(saved).toHaveCount(0);
    await expect(picker.locator('option[value="grist"]')).toHaveCount(0);
    await expect.poll(async () => JSON.parse((await storage()) ?? '{}').collections?.at(-1)?.tools).toEqual(['actual', 'unknown-example']);
  });
}

for (const language of ['en', 'es'] as const) {
  const es = language === 'es';
  const path = es ? '/es/mi-utilibre' : '/en/my-utilibre';
  const other = es ? '/en/my-utilibre' : '/es/mi-utilibre';
  const fragment = (label: string) => '#collection=' + Buffer.from(JSON.stringify({
    version: 1, language, collection: { label, tools: ['vert'] },
  })).toString('base64url');

  test(language + ' closing a shared preview also clears the language links', async ({ page }) => {
    await page.goto(path + fragment('Example'));
    const switcher = page.locator('.language-switch a:not([aria-current])');
    await expect(switcher).toHaveAttribute('href', other + fragment('Example'));
    await page.getByRole('button', { name: es ? 'Cerrar vista previa' : 'Close preview' }).click();
    await expect(page.locator('#toolkit-collection')).toBeFocused();
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('.language-switch a[href*="#"]')).toHaveCount(0);
    await switcher.click();
    await expect(page.locator('html')).toHaveAttribute('lang', es ? 'en' : 'es');
    await expect(page.locator('.toolkit-shared')).toBeEmpty();
    expect(await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBeNull();
  });

  test(language + ' preview history preserves an unsaved collection and its export', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'locks', { value: undefined });
    });
    await page.goto(path + fragment('First'));
    const preview = page.locator('.toolkit-shared h3');
    await expect(preview).toHaveText('First');
    await page.locator('#toolkit-add').selectOption('drawio');
    await page.getByRole('button', { name: es ? 'Fijar herramienta' : 'Pin tool', exact: true }).click();
    const warning = page.getByRole('status');
    await expect(warning).toContainText(es ? 'No se guardó' : 'Not saved');
    await page.locator('.toolkit-settings summary').click();
    const name = page.locator('.toolkit-settings input');
    await name.fill('Example draft');
    const requests: string[] = [];
    page.on('request', request => requests.push(request.url()));
    await page.evaluate(hash => { location.hash = hash; }, fragment('Second'));
    await expect(preview).toHaveText('Second');
    await expect(name).toHaveValue('Example draft');
    await page.goBack();
    await expect(preview).toHaveText('First');
    await page.goForward();
    await expect(preview).toHaveText('Second');
    await expect(page.locator('.language-switch a:not([aria-current])')).toHaveAttribute('href', other + fragment('Second'));
    await page.evaluate(() => { location.hash = 'collection=invalid'; });
    await expect(page.locator('.toolkit-shared h2')).toHaveText(es ? 'Colección compartida inválida' : 'Invalid shared collection');
    await expect(page.locator('.language-switch a[href*="#"]')).toHaveCount(0);
    await page.getByRole('button', { name: es ? 'Cerrar vista previa' : 'Close preview' }).click();
    await expect(name).toHaveValue('Example draft');
    await expect(warning).toContainText(es ? 'No se guardó' : 'Not saved');
    await page.locator('.toolkit-portability summary').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: es ? 'Exportar todas las colecciones' : 'Export all collections' }).click(),
    ]);
    const { readFile } = await import('node:fs/promises');
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
    expect(backup.collections).toHaveLength(1);
    expect(backup.collections[0].tools).toEqual(['drawio']);
    expect(await page.evaluate(() => localStorage.getItem('portal.toolkits.v1'))).toBeNull();
    expect(requests.filter(url => !url.startsWith('blob:'))).toEqual([]);
  });
}

for (const conflict of [false, true]) test('a waiting reset blocks overlapping edits and releases controls, conflict=' + conflict, async ({ page }) => {
  await page.goto('/en/my-utilibre');
  await page.locator('#toolkit-add').selectOption('drawio');
  const pin = page.getByRole('button', { name: 'Pin tool', exact: true });
  await pin.click();
  await expect(page.getByRole('status')).toContainText('Selection saved');
  await page.locator('.toolkit-portability summary').click();
  const reset = page.getByRole('button', { name: 'Reset only toolkit preferences' });
  const replace = page.getByRole('button', { name: 'Import and replace collections' });
  page.on('dialog', dialog => dialog.accept());
  await page.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request('portal.toolkits.v1', () => new Promise<void>(release => {
      window.addEventListener('release-test', () => release(), { once: true });
      ready();
    }));
  }));
  await reset.click();
  await expect(reset).toBeDisabled();
  await expect(replace).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Export all collections' })).toBeEnabled();
  await expect(page.locator('.toolkit-workspace')).toHaveJSProperty('inert', true);
  await expect(page.locator('.toolkit-shared')).toHaveJSProperty('inert', true);
  await page.evaluate(changed => {
    if (changed) localStorage.setItem('portal.toolkits.revision', '2');
    window.dispatchEvent(new Event('release-test'));
  }, conflict);
  await expect(page.getByRole('status')).toContainText(conflict ? 'Another tab' : 'Toolkit preferences removed');
  await expect(page.locator('.toolkit-workspace [data-tool-id="drawio"]')).toHaveCount(conflict ? 1 : 0);
  await expect(reset).toBeEnabled();
  await expect(replace).toBeEnabled();
  await expect(page.locator('.toolkit-workspace')).toHaveJSProperty('inert', false);
  await expect(page.locator('.toolkit-shared')).toHaveJSProperty('inert', false);
  await pin.focus();
  await expect(pin).toBeFocused();
});
