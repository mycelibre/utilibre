import { disableActionButton, labelledInput } from '../../src/utilities/dom';
import { portalDom, property } from './portal-dom';
import { describe, expect, it, vi } from 'vitest';
import { loadPublicConfig } from '../../src/config';
import { translate } from '../../src/i18n';
import { renderPage } from '../../src/pages/pages';
import { emptyToolkit, parseToolkit, shareFragment, toolkitKey, toolkitLimit } from '../../src/utilities/toolkits';

const config = {
  projectName: 'Utilibre', publicPortalOrigin: 'https://portal.example',
  defaultLanguage: 'en', publicSearchUrl: 'https://search.example/',
  enabledServices: ['searxng'], listedServices: [],
};

const setup = (path = '/en/') => portalDom(config, path);

describe('portal after initial rendering', () => {
  it('uses the embedded catalog and preserves a new-tab launch across navigation', async () => {
    const { document, location, values, scroll } = setup();
    await import('../../src/main');
    const launch = document.querySelector<HTMLAnchorElement>('[data-catalog-id="opentimestamps"] a.catalog-ledger-launch')!;
    expect(launch.getAttribute('href')).toBe('/ots/en.html');
    expect(launch.target).toBe('_blank');
    launch.click();
    expect(location.pathname).toBe('/en/');
    document.querySelector<HTMLButtonElement>('.theme-toggle')!.click();
    expect(values.get('portal.theme')).toBe('light');
    const disclosure = document.querySelector<HTMLAnchorElement>('a[href="/en/transparency"]')!;
    disclosure.click();
    await vi.waitFor(() => expect(document.querySelector('#privacy-opentimestamps')).toBeTruthy());
    expect(location.pathname).toBe('/en/transparency');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(location.href);
    expect(scroll).toHaveBeenCalled();
    location.pathname = '/es/';
    window.dispatchEvent(new Event('popstate'));
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('es'));
    expect(document.querySelector('[data-catalog-id="opentimestamps"] a[href="/ots/es.html"]')?.textContent).toContain('Revisar archivo');
    expect(document.querySelector('#verify-files a[href="/ots/es.html"]')?.textContent).toContain('sello de tiempo');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps an unavailable search distinct from missing observations and a failed poll', async () => {
    setup();
    const data = await loadPublicConfig();
    const checkedAt = new Date().toISOString();
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({
        checkedAt,
        services: [null, { id: 'searxng', checkedAt, status: 'unavailable' }, { id: 'other', status: 'operational' }],
      }))
      .mockResolvedValueOnce(Response.json({ checkedAt: 'invalid', services: [{ id: 'searxng', status: 'invalid' }] }))
      .mockResolvedValueOnce(new Response('', { status: 503 }));
    const main = await renderPage({ page: 'status', language: 'en' }, data, key => translate('en', key));
    const refresh = main.querySelector('button')!;
    const message = main.querySelector('.status-message')!;
    const list = main.querySelector('.status-list')!;
    await vi.waitFor(() => expect(list.textContent).toContain('Unavailable'));
    expect(list.childElementCount).toBe(1);
    expect(message.textContent).toContain('Last checked:');
    refresh.click();
    await vi.waitFor(() => expect(list.textContent).toContain('Not checked'));
    expect(message.textContent).toContain('Last checked:');
    refresh.click();
    await vi.waitFor(() => expect(message.textContent).toContain(translate('en', 'status.error')));
    expect(refresh.disabled).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const call of vi.mocked(fetch).mock.calls) {
      expect(call).toEqual(['/_portal/status', { credentials: 'omit', cache: 'no-store', signal: expect.any(AbortSignal) }]);
    }
  });

  it('previews a shared verifier, saves only on request, and resets only the toolkit', async () => {
    const shared = shareFragment({ id: 'group', label: 'Verification', tools: ['opentimestamps'] }, 'en');
    const { document, values } = setup('/en/my-utilibre' + shared);
    values.set('portal.theme', 'dark');
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    const main = await renderPage({ page: 'my', language: 'en' }, await loadPublicConfig(), key => translate('en', key));
    const button = (text: string) => [...main.querySelectorAll('button')].find(item => item.textContent === text)!;
    const saved = () => parseToolkit(values.get(toolkitKey)!);
    expect(main.querySelector('.toolkit-shared a')?.getAttribute('href')).toBe('/ots/en.html');
    expect(values.has(toolkitKey)).toBe(false);
    button('Save a copy to my collections').click();
    expect(saved().collections[1]?.tools).toEqual(['opentimestamps']);
    button('Use as starting collection').click();
    expect(saved().start).toBe(saved().collections[1]?.id);

    const search = main.querySelector<HTMLInputElement>('.toolkit-add input')!;
    search.value = 'C2PA';
    search.dispatchEvent(new document.defaultView!.Event('input'));
    main.querySelector<HTMLSelectElement>('#toolkit-add')!.value = 'c2pa';
    button('Pin tool').click();
    expect(saved().collections[1]?.tools).toEqual(['opentimestamps', 'c2pa']);
    main.querySelector<HTMLButtonElement>('[data-tool-id="c2pa"] button[data-direction="-1"]')!.click();
    expect(saved().collections[1]?.tools).toEqual(['c2pa', 'opentimestamps']);
    button('Unpin').click();
    expect(saved().collections[1]?.tools).toEqual(['opentimestamps']);

    button('Reset only toolkit preferences').click();
    expect(values.has(toolkitKey)).toBe(true);
    confirm.mockReturnValue(true);
    button('Reset only toolkit preferences').click();
    expect(values.has(toolkitKey)).toBe(false);
    expect(values.get('portal.theme')).toBe('dark');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('discards the last Redlib destination immediately on edit and routes only when enabled', async () => {
    const { document } = setup();
    const base = await loadPublicConfig();
    const route = { page: 'tool', language: 'en', toolId: 'private-router' } as const;
    for (const enabled of [false, true]) {
      const main = await renderPage(route, {
        ...base, enabledServices: enabled ? ['redlib'] : [], publicRedditUrl: 'https://reader.example/',
      }, key => translate('en', key));
      const form = main.querySelector('form')!;
      const field = form.querySelector('input')!;
      const submit = () => form.dispatchEvent(new document.defaultView!.Event('submit', { cancelable: true }));
      field.value = 'https://www.reddit.com/r/opensource/';
      submit();
      const result = main.querySelector('.router-result')!;
      if (!enabled) {
        expect(main.textContent).toContain(translate('en', 'router.notDeployed'));
        expect(result.childElementCount).toBe(0);
        continue;
      }
      const link = result.querySelector('a')!;
      expect(link.getAttribute('href')).toBe('https://reader.example/r/opensource/');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      field.value = 'https://example.org/';
      field.dispatchEvent(new document.defaultView!.Event('input'));
      expect(result.childElementCount).toBe(0);
      submit();
      expect(main.textContent).toContain(translate('en', 'router.unsupported'));
      field.value = '';
      submit();
      expect(main.textContent).toContain(translate('en', 'router.invalid'));
      expect(result.querySelector('a')).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('recovers from incomplete embedded configuration using only the public endpoint', async () => {
    const { document } = setup();
    document.querySelector('#public-page-config')!.textContent = '{';
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...config, enabledServices: [null, 'searxng'] }));
    expect((await loadPublicConfig()).enabledServices).toEqual(['searxng']);
    expect(fetch).toHaveBeenCalledWith('/_portal/config', expect.objectContaining({ credentials: 'omit', cache: 'no-store' }));
    vi.mocked(fetch).mockResolvedValueOnce(new Response('<p>Maintenance</p>'));
    const fallback = await loadPublicConfig();
    expect(fallback.publicSearchUrl).not.toBe(config.publicSearchUrl);
    expect(await loadPublicConfig()).toEqual(fallback);
  });

  it('preserves local collections on invalid or canceled imports and restores a confirmed backup', async () => {
    const { values } = setup('/en/my-utilibre');
    const before = JSON.stringify(emptyToolkit('en'));
    values.set(toolkitKey, before);
    const main = await renderPage({ page: 'my', language: 'en' }, await loadPublicConfig(), key => translate('en', key));
    document.body.append(main);
    const input = main.querySelector('input[type="file"]')!;
    const submit = [...main.querySelectorAll('button')].find(item => item.textContent === 'Import and replace collections')!;
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    submit.click();
    expect(main.textContent).toContain('Choose a JSON export first');
    const upload = (data: string) => {
      property(input, 'files', { value: [new File([data], 'selection.json')] });
      submit.click();
    };
    upload('x'.repeat(toolkitLimit + 1));
    expect(main.textContent).toContain('Import rejected');
    const backup = emptyToolkit('en');
    backup.collections[0]!.tools = ['opentimestamps', 'retired-example'];
    const valid = JSON.stringify(backup);
    upload(valid);
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(values.get(toolkitKey)).toBe(before);
    confirm.mockReturnValue(true);
    upload(valid);
    await vi.waitFor(() => expect(values.get(toolkitKey)).toBe(valid));
    const retired = main.querySelector('[data-tool-id="retired-example"]')!;
    expect(retired.textContent).toContain('Retired or unknown tool');
    expect(retired.querySelector('a')).toBeNull();
    upload('invalid export');
    await vi.waitFor(() => expect(main.textContent).toContain('Import rejected'));
    expect(values.get(toolkitKey)).toBe(valid);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('validates collection names and selects a surviving collection after deletion', async () => {
    const { values, document } = setup('/en/my-utilibre');
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    const main = await renderPage({ page: 'my', language: 'en' }, await loadPublicConfig(), key => translate('en', key));
    const click = (text: string) => [...main.querySelectorAll('button')].find(item => item.textContent === text)!.click();
    const saved = () => parseToolkit(values.get(toolkitKey)!);
    click('Create another collection');
    click('Create another collection');
    expect(saved().collections).toHaveLength(3);
    const name = main.querySelector<HTMLInputElement>('.toolkit-settings input')!;
    for (const invalid of [' ', 'Line\nbreak', 'DEL\u007f']) {
      name.value = invalid;
      click('Rename');
      expect(main.textContent).toContain('Enter a name using ordinary text');
      expect(saved().collections[2]?.label).toBe('New collection');
    }
    name.value = '  Work  ';
    click('Rename');
    click('Use as starting collection');
    click('Delete this collection');
    expect(saved().collections[2]?.label).toBe('Work');
    confirm.mockReturnValue(true);
    click('Delete this collection');
    expect(saved().start).toBe('default');
    const picker = main.querySelector<HTMLSelectElement>('#toolkit-collection')!;
    picker.value = saved().collections[1]!.id;
    picker.dispatchEvent(new document.defaultView!.Event('change'));
    click('Delete this collection');
    expect(saved().collections).toHaveLength(1);
    expect(saved().start).toBe('default');
  });
});

describe('accessible form controls', () => {
  it('associates distinct labels and preserves numeric and multi-file constraints', () => {
    setup();
    const files = labelledInput('Files', 'file', { multiple: true, accept: '.pdf' });
    const pages = labelledInput('Page range', 'number', { min: '1', max: '50', step: '1' });
    for (const field of [files, pages]) {
      expect(field.wrapper.querySelector('label')?.htmlFor).toBe(field.input.id);
    }
    expect(files.input.id).not.toBe(pages.input.id);
    expect(files.input).toMatchObject({ multiple: true, accept: '.pdf' });
    expect(pages.input).toMatchObject({ min: '1', max: '50', step: '1' });
  });

  it('restores focus once after completion without stealing it from another control', () => {
    const { document, focus } = setup();
    const action = document.createElement('button');
    const other = document.createElement('input');
    document.body.append(action, other);
    let active: Element | null = action;
    property(document, 'activeElement', { get: () => active });
    for (const next of [document.body, document.documentElement, null, other]) {
      active = action;
      const done = disableActionButton(action);
      expect(action.disabled).toBe(true);
      active = next;
      done();
      done();
      expect(action.disabled).toBe(false);
      expect(focus).toHaveBeenCalledTimes(next === other ? 0 : 1);
      focus.mockClear();
    }
  });
});

it.each(['quota','blocked','malformed','version','conflict','uncoordinated','merge','write','reset'])('keeps unsaved changes recoverable on %s', async mode => {
 const {values} = setup('/en/my-utilibre');
 const old = emptyToolkit('en');
 old.collections[0]!.tools=['wbo','ntfy'];
 const data = mode==='malformed'?'{':mode==='version'?'{"version":4}':JSON.stringify(old);
 values.set(toolkitKey,data);
 if(mode==='blocked')vi.spyOn(localStorage,'getItem').mockImplementation(()=>{throw Error('denied');});
 if(mode==='quota'||mode==='write')vi.spyOn(localStorage,'setItem').mockImplementation(()=>{throw mode==='quota'?new DOMException('full','QuotaExceededError'):'blocked';});
 if(mode==='uncoordinated')vi.stubGlobal('navigator',{});
 const main=await renderPage({page:'my',language:'en'},await loadPublicConfig(),key=>translate('en',key));
 const button=(label:string)=>[...main.querySelectorAll('button')].find(x=>x.textContent===label)!;
 if(mode==='malformed'||mode==='version'){
   expect(main.textContent).toContain(mode==='version'?'Unsupported version':'Damaged data');
   button('Download original data').click();
 }
 if(mode==='conflict'||mode==='reset')values.delete(toolkitKey);
 if(mode==='merge'){
   old.collections[0]!.tools.push('bentopdf');
   values.set(toolkitKey,JSON.stringify(old));
 }
 const stored=values.get(toolkitKey);
 if(mode==='reset'){
   vi.stubGlobal('confirm',()=>true);
   button('Reset only toolkit preferences').click();
 }else{
   main.querySelector<HTMLInputElement>('.toolkit-settings input')!.value='New name';
   button('Rename').click();
 }
 if(mode==='merge'){
  expect(parseToolkit(values.get(toolkitKey)!).collections[0]).toEqual({...old.collections[0],label:'New name'});
  expect(main.textContent).toContain('read and publish');
  expect(main.textContent).toContain('export SVG');
 }else{
  expect(main.textContent).toContain(mode==='quota'?'Storage is full':'Not saved');
  expect(values.get(toolkitKey)).toBe(stored);
 }
});

it.each(['en','es'] as const)('rejects future, stale and duplicate health data in %s',async lang=>{
 setup();
 const data=await loadPublicConfig();
 const now=Date.now();
 for (const [age,rowAge,duplicate] of [[-30000,0,false],[600000,0,false],[0,-30000,false],[0,600000,false],[0,0,true]] as const) {
  const item={id:'searxng',status:'operational',checkedAt:new Date(now-rowAge)};
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({checkedAt:new Date(now-age),services:duplicate?[item,item]:[item]}));
  const main=await renderPage({page:'status',language:lang},data,key=>translate(lang,key));
  await vi.waitFor(()=>expect(main.querySelector('.status-unknown')).toBeTruthy());
  expect(main.querySelector('.status-operational')).toBeNull();
 }
});

it.each(['en', 'es'] as const)('accepts whole-second reader checks and expires each at its own deadline (%s)', async language => {
  const { document } = setup();
  const data = {
    ...await loadPublicConfig(), enabledServices: ['redlib', 'priviblur'],
    publicRedditUrl: 'https://redlib.example/', publicTumblrUrl: 'https://priviblur.example/',
  };
  const now = Date.parse('2026-10-12T12:00:00Z');
  vi.useFakeTimers({ now });
  try {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ checkedAt: new Date(now), services: [
      { id: 'redlib', status: 'operational', checkedAt: '2026-10-11T00:00:05Z' },
      { id: 'priviblur', status: 'degraded', checkedAt: '2026-10-12T11:45:10Z' },
    ] }));
    const main = await renderPage({ page: 'status', language }, data, key => translate(language, key));
    document.body.append(main);
    await vi.waitFor(() => expect(main.querySelectorAll('.status-item')).toHaveLength(2));
    expect(main.querySelector('.status-operational')?.parentElement?.textContent).toContain('Redlib');
    expect(main.querySelector('.status-degraded')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(5001);
    expect(main.querySelector('.status-unknown')?.parentElement?.textContent).toContain('Redlib');
    expect(main.querySelector('.status-degraded')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(5000);
    expect(main.querySelectorAll('.status-unknown')).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});

it('keeps contradictory and post-report observations unknown even on resume', async () => {
  const { document } = setup();
  const data = await loadPublicConfig();
  const now = Date.now();
  const valid = { id: 'searxng', status: 'operational', checkedAt: new Date(now) };
  vi.useFakeTimers({ now });
  try {
    for (const services of [
      [valid, { id: valid.id, status: 'unknown' }], [{ id: valid.id }, valid],
      [{ ...valid, checkedAt: new Date(now + 1000) }],
    ]) {
      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ checkedAt: new Date(now), services }));
      const main = await renderPage({ page: 'status', language: 'en' }, data, key => translate('en', key));
      document.body.append(main);
      await vi.waitFor(() => expect(main.querySelector('.status-item')).toBeTruthy());
      expect(main.querySelector('.status-unknown')).toBeTruthy();
      await vi.advanceTimersByTimeAsync(2000);
      window.dispatchEvent(new Event('pageshow'));
      expect(main.querySelector('.status-unknown')).toBeTruthy();
      main.remove();
    }
  } finally { vi.useRealTimers(); }
});

it.each(['en','es'] as const)('ages dated observations on resume, timeout and teardown (%s)',async lang=>{
  const {document}=setup();
  const data=await loadPublicConfig();
  const now=Date.now();
  const stamp=(age=0)=>new Date(now-age).toISOString();
  const services=['mumble','redlib','searxng'].map((id,i)=>({
    id,status:'operational',checkedAt:stamp([600000,129600000,119000][i])
  }));
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({checkedAt:stamp(),services}));
  vi.useFakeTimers({now});
  try {
    const callbacks:(()=>void)[]=[];
    vi.stubGlobal('MutationObserver',class {
      constructor(fn:()=>void){callbacks.push(fn);}
      observe(){}
      disconnect(){}
    });
    const main=await renderPage({page:'status',language:lang},data,key=>translate(lang,key));
    document.body.append(main);
    callbacks.forEach(fn=>fn());
    await vi.waitFor(()=>expect(main.querySelector('.status-operational'),main.querySelector('.status-message')?.textContent??'').toBeTruthy());
    window.dispatchEvent(new Event('pageshow'));
    await vi.advanceTimersByTimeAsync(1001);
    expect(main.querySelector('.status-unknown')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(120001);
    expect(main.querySelector('.status-message')?.textContent).toContain(lang==='es'?'vencidos':'expired');
    window.dispatchEvent(new Event('pageshow'));
    main.remove();
    callbacks.forEach(fn=>fn());
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {vi.useRealTimers();}
});

it.each(['other-tab','reset','refused'])('serializes multiple held edits across %s',async mode=>{
  const {values}=setup('/en/my-utilibre');
  const held: (()=>void)[]=[];
  vi.stubGlobal('navigator',{locks:{request:(_key:string,write:()=>void)=>{
    held.push(write);
    return Promise.resolve();
  }}});
  const base=emptyToolkit('en');
  values.set(toolkitKey,JSON.stringify(base));
  const main=await renderPage({page:'my',language:'en'},await loadPublicConfig(),key=>translate('en',key));
  const button=(label:string)=>[...main.querySelectorAll('button')].find(x=>x.textContent===label)!;
  for(const id of ['drawio','bentopdf']){
    const select=main.querySelector<HTMLSelectElement>('#toolkit-add')!;
    property(select,'value',{value:id,writable:true});
    button('Pin tool').click();
    expect(button('Reset only toolkit preferences').disabled).toBe(true);
  }
  expect(held).toHaveLength(2);
  if(mode==='reset')values.delete(toolkitKey);
  if(mode==='refused')vi.spyOn(localStorage,'setItem').mockImplementation(()=>{throw Error('refused');});
  if(mode==='other-tab'){
    base.collections[0]!.tools=['vert'];
    values.set(toolkitKey,JSON.stringify(base));
  }
  for(const write of held)write();
  expect(button('Reset only toolkit preferences').disabled).toBe(false);
  if(mode==='other-tab'){
    expect(parseToolkit(values.get(toolkitKey)!).collections[0]!.tools).toEqual(['vert','drawio','bentopdf']);
  }else{
    expect(main.textContent).toContain('Not saved');
    expect(values.get(toolkitKey)).toBe(mode==='reset'?undefined:JSON.stringify(base));
  }
});

it.each(['file', 'edit', 'reset', 'leave', 'failure'])('ignores a late import after a newer action: %s', async mode => {
  const { values, document } = setup('/en/my-utilibre');
  const initial = JSON.stringify(emptyToolkit('en'));
  values.set(toolkitKey, initial);
  const main = await renderPage({ page: 'my', language: 'en' }, await loadPublicConfig(), key => translate('en', key));
  document.body.append(main);
  const input = main.querySelector<HTMLInputElement>('input[type=file]')!;
  const button = (text: string) => [...main.querySelectorAll('button')].find(item => item.textContent === text)!;
  const confirm = vi.fn(() => true);
  vi.stubGlobal('confirm', confirm);
  let resolve!: (buffer: ArrayBuffer) => void;
  let reject!: (error: Error) => void;
  const pending = new Promise<ArrayBuffer>((done, fail) => { resolve = done; reject = fail; });
  const file = new File([], 'example.json');
  property(file, 'arrayBuffer', { value: () => pending });
  property(input, 'files', { value: [file] });
  button('Import and replace collections').click();
  if (mode === 'file') {
    property(input, 'files', { value: [new File([], 'next.json')] });
    input.dispatchEvent(new document.defaultView!.Event('change'));
  } else if (mode === 'reset') {
    button('Reset only toolkit preferences').click();
    expect(values.has(toolkitKey)).toBe(false);
  } else if (mode === 'leave') {
    main.remove();
  } else {
    property(main.querySelector('#toolkit-add')!, 'value', { value: 'drawio' });
    button('Pin tool').click();
    expect(parseToolkit(values.get(toolkitKey)!).collections[0]!.tools).toEqual(['drawio']);
  }
  const stored = values.get(toolkitKey);
  const message = main.querySelector('.status-message')!.textContent;
  confirm.mockClear();
  if (mode === 'failure') reject(Error('read'));
  else resolve(new TextEncoder().encode(JSON.stringify(emptyToolkit('es'))).buffer);
  await Promise.resolve();
  expect(confirm).not.toHaveBeenCalled();
  expect(values.get(toolkitKey)).toBe(stored);
  expect(main.querySelector('.status-message')!.textContent).toBe(message);
});
