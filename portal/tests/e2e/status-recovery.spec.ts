import { expect, test } from '@playwright/test';

for (const language of ['en', 'es']) {
  test(language+' status preserves observation time through failure, deadline and recovery', async ({page}) => {
    await page.clock.install();
    const config={projectName:'Utilibre',defaultLanguage:language,supportUrl:'',
      publicPdfUrl:'https://pdf.utility.test/',enabledServices:['bentopdf']};
    await page.route('**/_portal/config',route=>route.fulfill({json:config}));
    let calls=0;
    let resume=()=>{};
    const pending=new Promise<void>(resolve=>{resume=resolve;});
    await page.route('**/_portal/status',async route=>{
      const n=++calls;
      if(n===2)return route.fulfill({status:503});
      if(n===3)await pending;
      const checkedAt=new Date(await page.evaluate(()=>Date.now())).toISOString();
      await route.fulfill({json:{checkedAt,services:[{id:'bentopdf',checkedAt,status:n===3?'unavailable':'operational'}]}});
    });
    await page.goto(language==='es'?'/es/estado':'/en/status');
    const status=page.locator('.status-message');
    const refresh=page.locator('.status-message + button');
    const green=page.locator('.status-item .status-operational');
    await expect(green).toHaveCount(1);
    const previous=await status.innerText();
    expect(previous).toContain(language==='es'?'Última revisión':'Last checked');
    await refresh.click();
    await expect(status).toContainText(language==='es'?'falló':'failed');
    await expect(status).toContainText(previous);
    await expect(green).toHaveCount(0);
    await refresh.click();
    await expect.poll(()=>calls).toBe(3);
    await page.clock.fastForward(27000);
    await expect(refresh).toBeEnabled();
    await expect(status).toContainText(previous);
    await expect(green).toHaveCount(0);
    await refresh.click();
    await expect(green).toHaveCount(1);
    resume();
    await expect(status).not.toContainText(previous);
    await expect(green).toHaveCount(1);
    expect(calls).toBe(4);
  });
}

for(const language of ['en','es'])test(language+' drops undated observations and expires idle rows without polling',async({page})=>{
  await page.clock.install();
  await page.route('**/_portal/config',route=>route.fulfill({json:{projectName:'Utilibre',defaultLanguage:language,supportUrl:'',
    publicPdfUrl:'https://pdf.utility.test/',enabledServices:['bentopdf']}}));
  let calls=0;
  await page.route('**/_portal/status',async route=>{
    const checkedAt=new Date(await page.evaluate(()=>Date.now())).toISOString();
    await route.fulfill({json:{checkedAt,services:[{id:'bentopdf',checkedAt:++calls===1?undefined:checkedAt,status:'operational'}]}});
  });
  await page.goto(language==='es'?'/es/estado':'/en/status');
  await expect(page.locator('.status-item .status-unknown')).toHaveCount(1);
  await page.locator('.status-message + button').click();
  await expect(page.locator('.status-item .status-operational')).toHaveCount(1);
  await page.clock.fastForward(121000);
  await expect(page.locator('.status-item .status-unknown')).toHaveCount(1);
  await expect(page.locator('.status-message')).toContainText(language==='es'?'vencidos':'expired');
  expect(calls).toBe(2);
});

for (const language of ['en', 'es']) test(language+' expires the timeline result independently of a fresh portal report', async ({page}) => {
  await page.clock.install();
  await page.route('**/_portal/config', route => route.fulfill({ json: {
    projectName:'Utilibre', defaultLanguage:language, supportUrl:'',
    publicTumblrUrl:'https://reader.utility.test/', enabledServices:['priviblur'],
  } }));
  let calls = 0;
  await page.route('**/_portal/status', async route => {
    calls++;
    const now = await page.evaluate(() => Date.now());
    await route.fulfill({ json: { checkedAt:new Date(now).toISOString(), services:[
      { id:'priviblur', checkedAt:new Date(now-890000).toISOString(), status:'degraded' },
    ] } });
  });
  await page.goto(language === 'es' ? '/es/estado' : '/en/status');
  await expect(page.locator('.status-item .status-degraded')).toHaveCount(1);
  await page.clock.fastForward(11000);
  await expect(page.locator('.status-item .status-unknown')).toHaveCount(1);
  expect(calls).toBe(1);
});
