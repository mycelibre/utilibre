import { addMaintenanceNotice } from '../components/maintenance-strip';
import { tasks, taskPath } from './task-index.ts';
import { licenseText, reviewedFossProviders, yopassWeb } from '../catalog/upstreams';
import { renderSecurity, policySection, abuseSection } from './policy-pages';
import { catalog, catalogEntry, localized, reviewedServices, type CatalogEntry, type DiscoveryGroup, type OperationalStatus } from '../catalog/catalog';
import { discoveryGroups, discoverEntries, entryGroup, entryLaunch, entryLaunchable, serviceConfigured, normalizeGroup, catalogViews, type CatalogView, type CatalogDiscoveryState } from '../catalog/discovery';
import { localizedSupportUrl } from '../catalog/locale-links';
import { renderCatalogList } from '../components/catalog-ledger';
import { privacyLabels } from '../components/privacy-labels';
import { isOfficialPortal, projectProfiles, type PublicConfig } from '../config';
import type { Language, TranslationKey } from '../i18n';
import { routePath, staticRobots, type Route, type StaticPage } from '../routes';
import { append, disableActionButton, element, type Translate } from '../utilities/dom';
import { renderTaskGuide } from './task-guides';
import { practicalGuides, practicalGuidePath } from './guide-index';
import { accessText, accountRecoveryText, privacyAnswers } from '../catalog/guidance';
import { retiredAccounts } from '../catalog/existing-sign-in';
import { renderOfflineTools } from './offline-tools';
import { scenarioCollections } from './collection-index';
import { renderCollectionLinks } from './collection-links';

type PortalPage = HTMLElement & { refreshFragment?: () => void };

export async function renderPage(route: Route, config: PublicConfig, t: Translate, searchParams = new URLSearchParams()): Promise<PortalPage> {
  if (route.page === 'task') {
    const { renderTask } = await import('./task-page');
    return renderTask(route.taskId!, route.language, config, true);
  }
  if (route.page === 'experiments' || route.page === 'workshops') {
    const { renderLearning } = await import('./learning');
    return renderLearning(route.page, route.language, t, config, true);
  }
  if (route.page === 'select') {
    const { renderSelect } = await import('./select');
    return renderSelect(route.language);
  }
  if (route.page === 'your-data') {
    const { renderYourData } = await import('./your-data');
    return renderYourData(route.language, t);
  }
  if (route.page === 'abuse') {
    const { renderAbuseReport } = await import('./abuse-report');
    return renderAbuseReport(route.language, t, { acceptable: routePath('acceptable', route.language), security: routePath('security', route.language) });
  }
  if (route.page === 'guides' || route.page === 'guide') {
    const { renderPracticalGuides } = await import('./practical-guides');
    return renderPracticalGuides(route.language, config, route.guideId, true);
  }
  if (route.page === 'collection') {
    const { renderScenarioCollection } = await import('./scenario-collections');
    return renderScenarioCollection(route.collectionId || '', route.language, config, true);
  }
  if (route.page === 'my') {
    const { renderMyUtilibre } = await import('./my-utilibre');
    return renderMyUtilibre(route.language, config, true);
  }
  if (route.page === 'tool' && route.toolId) return renderToolPage(route.toolId, route.language, config, t);
  if (route.page === 'status') return renderStatus(route.language, config, t);
  return renderStaticPage(route, config, t, searchParams);
}

// Synchronous public content is shared by the browser and server renderer.
// No health probes, visitor data, tool code, or third-party fetches run here.
export function renderStaticPage(route: Route, config: PublicConfig, t: Translate, searchParams = new URLSearchParams()): HTMLElement {
  if (route.page === 'offline') return renderOfflineTools(route.language, config);
  if (route.page === 'support' && !config.supportUrl) return renderNotFound(route.language, t);
  if (route.page === 'home') return renderHome(route.language, config, t, searchParams);
  if (route.page === 'services') return renderServices(route.language, config, t);
  if (route.page === 'tools') return renderTools(route.language, config, t);
  if (route.page === 'transparency') return renderTransparency(route.language, config, t);
  if (route.page === 'security') return renderSecurity(route.language, t);
  if (route.page === 'privacy') return renderPrivacy(route.language, config, t);
  if (route.page === 'about') {
    const es = route.language === 'es';
    const main = prosePage(t('about.title'), '', [['about.title', 'about.body1'], ['about.upstream.title', 'about.body2']], t, true);
    const channels = element('div','guide-links');
    const participation = infoSection(es ? 'Cómo participar' : 'How to participate', es
      ? 'Podés informar de un problema, proponer un cambio o comentar una decisión en español o inglés. Usá el canal privado para datos sensibles.'
      : 'Report a problem, propose a change or comment on a decision in English or Spanish. Use private channels for sensitive details.',
      externalLink('https://github.com/mycelibre/utilibre/issues', es ? 'Propuestas públicas' : 'Public proposals'));
    if (isOfficialPortal(config)) {
      const notice = element('p');
      const security = element('a', 'text-link', es ? 'canal privado' : 'private reporting channel');
      security.href = routePath('security', route.language);
      notice.append(es ? 'Seguinos en Mastodon o Bluesky para conocer nuevas guías y cambios en las herramientas. Si encontrás un problema de seguridad, usá el '
        : 'Follow us on Mastodon or Bluesky for new guides and changes to the tools. For security issues, use our ', security, '.');
      const links = element('div', 'guide-links');
      for (const { name, href, handle, feed } of projectProfiles) {
        const account = externalLink(href, handle);
        account.setAttribute('aria-label', name + ' ' + handle);
        const rss = externalLink(feed, es ? `Publicaciones de ${name} por RSS (externo)` : `${name} posts via RSS (external)`);
        for (const link of [account, rss]) link.setAttribute('referrerpolicy', 'no-referrer');
        links.append(account, rss);
      }
      participation.append(notice, links);
    }
    for (const [page, text] of [['security',es ? 'Aviso privado de seguridad' : 'Private security reports'],
      ['abuse',es ? 'Denunciar abuso' : 'Report abuse'],['your-data',es ? 'Exportar y borrar datos' : 'Export and delete data']] as const) {
      const a = element('a','',text); a.href = routePath(page,route.language); channels.append(a);
    }
    main.append(
      infoSection(es ? 'Quién responde' : 'Who is responsible', es
        ? 'Una persona voluntaria opera Utilibre. La cuenta mycelibre mantiene el repositorio. La persona responsable decide qué se publica, autoriza los despliegues y administra el acceso, los respaldos y la recuperación. Contribuir código no da acceso al servidor.'
        : 'A volunteer operator runs Utilibre. The mycelibre account maintains the repository. The operator decides what ships, authorizes deployments and manages access, backups and recovery. Contributing code grants no server access.',
        externalLink('https://github.com/mycelibre/utilibre/blob/main/GOVERNANCE.md',es ? 'Cómo se toman las decisiones' : 'How decisions are made')),
      infoSection(es ? 'Cómo elegimos las herramientas' : 'How we choose tools', es
        ? 'Revisamos la licencia, los datos que salen del dispositivo, el consumo de recursos y la posibilidad de mantener el servicio. Podemos suspender o retirar una herramienta si deja de funcionar o si ya no podemos operarla de forma segura.'
        : 'We review licensing, data flows, resource use and what it takes to maintain each service. We may suspend or retire a tool if it stops working reliably or we can no longer run it safely.',
        externalLink('https://github.com/mycelibre/utilibre/blob/main/FOSS_POLICY.md', es ? 'Política de software libre' : 'Software policy')),
      infoSection(es ? 'Incidentes y continuidad' : 'Incidents and continuity', es
        ? 'La persona responsable investiga los avisos privados, coordina la respuesta a incidentes y atiende las denuncias de abuso. No hay un relevo comprobado. Si no pudiera continuar, los servicios y la recuperación de datos podrían interrumpirse. Guardá una copia independiente de tu trabajo.'
        : 'The operator investigates private reports, coordinates incident response and handles abuse complaints. There is no tested succession plan. Services and data recovery could be interrupted if the operator cannot continue. Keep an independent copy of your work.', channels),
      participation,
      infoSection(t('transparency.why.title'), t('transparency.why.body')),
    );
    return main;
  }
  if (route.page === 'acceptable') return renderAcceptable(config, t);
  if (route.page === 'support') return renderSupport(route.language, config, t);
  if (route.page === 'software') return renderSoftware(route.language, config, t);
  if (route.page === 'labels') return renderLabelGuide(t);
  if (route.page === 'pdf' || route.page === 'qr') return renderTaskGuide(route.page, route.language, config);
  return renderNotFound(route.language, t);
}

function renderHome(language: Language, config: PublicConfig, t: Translate, searchParams: URLSearchParams): HTMLElement {
  const main = pageContainer('home-page');
  const layout = element('div', config.supportUrl ? 'home-ledger-layout' : 'home-ledger-layout home-ledger-layout-no-support');
  const state = discoveryState(searchParams);
  const entries = discoverEntries(config, language, state);

  const index = element('aside', 'ledger-index');
  index.setAttribute('aria-label', t('home.catalog.taskIndex'));
  const guideword = element('p', 'ledger-guideword', t('home.catalog.taskIndex'));
  const taskCue = element('p', 'task-scroll-cue', t('home.catalog.taskCue').replace('{count}', String(discoveryGroups.length)));
  const taskNav = element('nav', 'task-navigation');
  taskNav.setAttribute('aria-label', t('home.catalog.taskIndex'));
  const taskList = element('ol', 'task-index-list');
  discoveryGroups.forEach((group, position) => {
    const item = element('li');
    const link = element('a');
    link.href = catalogUrl(language, { ...state, group, view: state.view === 'featured' ? 'public' : state.view });
    if (state.group === group) link.setAttribute('aria-current', 'page');
    append(
      link,
      element('span', 'task-number', String(position + 1).padStart(2, '0')),
      element('span', 'task-label', discoveryGroupLabel(group, t)),
    );
    item.append(link);
    taskList.append(item);
  });
  taskNav.append(taskList);

  const note = element('p', 'ledger-index-note', t('home.catalog.indexNote'));
  const references = element('nav', 'ledger-reference-links');
  references.setAttribute('aria-label', t('home.catalog.title'));
  const labels = element('a', 'catalog-context-link', t('footer.labels'));
  labels.href = routePath('labels', language);
  const software = element('a', 'catalog-context-link', t('footer.software'));
  software.href = routePath('software', language);
  append(references, labels, software);
  const guideIndex = element('a', 'catalog-context-link', t('common.stepByStepGuides')); guideIndex.href = routePath('guides', language); references.append(guideIndex);
  const folio = element('p', 'ledger-folio', `UTILIBRE · ${String(discoveryGroups.length).padStart(2, '0')} ${t('home.catalog.taskGroups')}`);
  append(index, guideword, taskCue, taskNav, note, references, folio);

  const workspace = element('div', 'ledger-workspace');
  const finder = element('section', 'ledger-finder');
  const finderCopy = element('div', 'ledger-finder-copy');
  append(finderCopy, element('h1', '', t('home.title')), element('p', '', t('home.lead')));
  const form = element('form', 'catalog-search');
  form.setAttribute('role', 'search');
  form.setAttribute('method', 'get');
  form.setAttribute('action', `${routePath('home', language)}#catalog`);
  const label = element('label', '', t('home.catalog.searchLabel'));
  label.setAttribute('for', 'catalog-query');
  const searchControl = element('div', 'catalog-search-control');
  const input = element('input');
  input.id = 'catalog-query';
  input.name = 'q';
  input.type = 'search';
  input.maxLength = 160;
  input.setAttribute('aria-controls', 'catalog');
  input.value = state.query ?? '';
  input.placeholder = t('home.catalog.searchPlaceholder');
  const submit = element('button', '', t('home.catalog.searchButton'));
  submit.type = 'submit';
  append(searchControl, input, submit);
  append(form, label, searchControl);
  // Every new search covers the full catalog. Category and access links can
  // narrow the results afterwards, without silently restricting the next query.
  const searchView = element('input');
  searchView.type = 'hidden'; searchView.name = 'view'; searchView.value = 'all';
  form.append(searchView);
  append(finder, finderCopy, form);

  const verification = element('nav', 'file-verification');
  verification.id = 'verify-files';
  verification.setAttribute('aria-label', t('home.verify'));
  for (const [id, label] of [['opentimestamps', 'home.verify.timestamp'], ['c2pa', 'home.verify.credentials']] as const) {
    const entry = entries.find(item => item.id === id);
    const launch = entry && entryLaunch(entry, language, config);
    if (!launch) continue;
    const link = externalLink(launch.href, t(label));
    link.setAttribute('aria-label', `${t(label)} (${t('a11y.opensNewTab')})`);
    const arrow = element('span', '', ' ↗');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
    verification.append(link);
  }

  const views = element('nav', 'catalog-views');
  views.setAttribute('aria-label', t('a11y.toolAccess'));
  const visibleViews = catalogViews.filter(view => view !== 'pilots');
  for (const view of visibleViews) {
    const link = element('a', 'catalog-mode-link', t(`home.catalog.${view}`));
    link.href = catalogUrl(language, view === 'featured' ? {} : { ...state, view });
    if (state.view === view) link.setAttribute('aria-current', 'page');
    views.append(link);
  }
  const accessNote = element('p', 'catalog-view-note', t(`home.catalog.${state.view || 'featured'}Note`));

  const catalogSection = element('section', 'catalog-ledger');
  catalogSection.id = 'catalog';
  catalogSection.tabIndex = -1;
  catalogSection.setAttribute('aria-labelledby', 'catalog-title');
  const catalogHeader = element('header', 'catalog-ledger-header');
  const stateLabel = catalogStateLabel(state, t);
  const stateCode = element('span', 'catalog-ledger-code', catalogStateCode(state, language));
  stateCode.setAttribute('aria-hidden', 'true');
  const heading = element('div', 'catalog-ledger-heading');
  const title = element('h2', '', stateLabel);
  title.id = 'catalog-title';
  heading.append(title);
  const processing = element('span', 'catalog-ledger-column-label', t('home.catalog.processing'));
  const launch = element('span', 'catalog-ledger-column-label catalog-ledger-column-action', t('home.catalog.action'));
  processing.setAttribute('aria-hidden', 'true');
  launch.setAttribute('aria-hidden', 'true');
  append(catalogHeader, stateCode, heading, processing, launch);
  const resultCount = element('p', 'catalog-result-count', `${entries.length} ${entries.length === 1 ? t('home.catalog.oneResult') : t('home.catalog.results')}`);
  resultCount.setAttribute('role', 'status');
  resultCount.setAttribute('aria-live', 'polite');
  let list = renderCatalogList(entries, language, config, t, {
    ariaLabel: stateLabel,
    emptyText: t('home.catalog.empty'),
    headingLevel: 3,
    processingNote: 'summary',
    showSource: true,
  });
  append(catalogSection, catalogHeader, resultCount, list);
  const clear = element('a', 'catalog-clear', t('home.catalog.clear'));
  clear.href = catalogUrl(language, {});
  clear.hidden = !state.query && !state.group && state.view === 'featured';
  catalogSection.append(clear);
  workspace.append(finder);
  const collections = renderCollectionLinks(language);
  collections.hidden = Boolean(state.query || state.group || state.view !== 'featured');
  if (!collections.hidden && verification.childElementCount) finder.append(verification);
  const shortcuts = element('nav','task-shortcuts');
  shortcuts.setAttribute('aria-label', language === 'es' ? 'Tareas frecuentes' : 'Common tasks');
  shortcuts.hidden = collections.hidden;
  for (const task of tasks.slice(0,5)) {
    const anchor = element('a','', task.title[language]);
    anchor.href = taskPath(task,language);
    shortcuts.append(anchor);
  }
  workspace.append(shortcuts,collections);
  append(workspace, views, accessNote, catalogSection);

  append(layout, index, workspace);
  if (config.supportUrl) {
    const support = element('aside', 'ledger-support');
    const supportLink = element('a', '', t('home.support.link'));
    supportLink.href = routePath('support', language);
    append(support, element('h2', '', t('home.support.title')), element('p', '', t('home.support.body')), supportLink);
    layout.append(support);
  }
  addMaintenanceNotice(main, language);
  main.append(layout);
  // Keep the downloadable exercises visible in the initial document. Only
  // offer a workflow when all of its tools are enabled on this installation.
  const practice = element('section', 'home-difference');
  const practiceLinks = element('nav', 'guide-links home-difference-links');
  const practiceTitle = element('h2', '', language === 'es' ? 'Practicá con archivos de ejemplo' : 'Try a project with sample files');
  practiceTitle.id = 'practice-title';
  practiceLinks.setAttribute('aria-labelledby', practiceTitle.id);
  for (const id of ['openresume', 'markdown-export', 'glyphr', 'jscad']) {
    const guide = practicalGuides.find(item => item.id === id);
    if (!guide?.hasSamples || !guide.tools.every(tool => {
      const entry = catalogEntry(tool.id);
      return entry && entryLaunchable(entry, config);
    })) continue;
    const link = element('a', 'text-link', guide.copy[language].title);
    link.href = practicalGuidePath(id, language);
    practiceLinks.append(link);
  }
  if (practiceLinks.childElementCount) {
    append(practice, practiceTitle, practiceLinks);
    main.append(practice);
  }
  const difference = element('section', 'home-difference');
  const differenceTitle = element('h2', '', t('home.difference.title'));
  differenceTitle.id = 'home-difference-title';
  difference.setAttribute('aria-labelledby', differenceTitle.id);
  const points = element('ul', 'home-difference-points');
  for (const key of ['labels', 'limits', 'local', 'independent'] as const) {
    const item = element('li');
    append(item, element('h3', '', t(`home.difference.${key}.title`)), element('p', '', t(`home.difference.${key}`)));
    points.append(item);
  }
  append(difference, differenceTitle, element('p', '', t('home.collectionNote')), points);
  const more = element('div', 'guide-links home-difference-links');
  for (const [page, key] of [['labels', 'footer.labels'], ['transparency', 'nav.transparency']] as const) {
    const link = element('a', 'text-link', t(key)); link.href = routePath(page, language); more.append(link);
  }
  difference.append(more); main.append(difference);

  // Filter locally without replacing the focused field. Keep native GET/Enter
  // submission available before hydration and when JavaScript is unavailable.
  let frame = 0;
  const updateSearch = (view: CatalogDiscoveryState['view'] = 'all', group?: DiscoveryGroup) => {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(() => {
      if (!main.isConnected) return;
      const next: CatalogDiscoveryState = { query: input.value.trim().slice(0, 160) || undefined, view, group };
      const matches = discoverEntries(config, language, next);
      const label = catalogStateLabel(next, t);
      const replacement = renderCatalogList(matches, language, config, t, {
        ariaLabel: label, emptyText: t('home.catalog.empty'), headingLevel: 3,
        processingNote: 'summary', showSource: true,
      });
      list.replaceWith(replacement); list = replacement;
      title.textContent = label;
      stateCode.textContent = catalogStateCode(next, language);
      resultCount.textContent = `${matches.length} ${matches.length === 1 ? t('home.catalog.oneResult') : t('home.catalog.results')}`;
      accessNote.textContent = t(`home.catalog.${view}Note`);
      clear.hidden = false; collections.hidden = true;
      verification.remove();
      taskList.querySelectorAll<HTMLAnchorElement>('a').forEach((link, index) => {
        link.href = catalogUrl(language, { view: 'all', group: discoveryGroups[index] });
        if (discoveryGroups[index] === group) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      });
      views.querySelectorAll<HTMLAnchorElement>('a').forEach((link, index) => {
        const choice = visibleViews[index];
        link.href = catalogUrl(language, choice === 'featured' ? {} : { view: choice });
        if (choice === view) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      });
      // Only a submitted GET may move a draft into navigation or history.
    });
  };
  let editing = false;
  const draft = () => { editing = true; updateSearch(); };
  for (const container of [views,taskList]) {
    container.querySelectorAll('a').forEach((link,index) => {
      link.addEventListener('click', event => {
        if (!editing || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
        event.preventDefault();
        if (container === views) updateSearch(visibleViews[index]);
        else updateSearch('all',discoveryGroups[index]);
      });
    });
  }
  input.addEventListener('input', event => { if (!(event as InputEvent).isComposing) draft(); });
  input.addEventListener('compositionstart', () => { window.cancelAnimationFrame(frame); });
  input.addEventListener('compositionend', draft);
  return main;
}

function renderServices(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('services.title'), t('services.intro'));
  const deployed = element('section', 'section');
  deployed.append(element('h2', '', t('services.deployedTitle')));
  deployed.append(renderCatalogList(deployedEntries(config), language, config, t, {
    ariaLabel: t('services.deployedTitle'),
    emptyText: t('home.noServices'),
    headingLevel: 3,
    processingNote: 'full',
    showSource: true,
  }));
  main.append(deployed);
  return main;
}

function renderTools(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('tools.title'), t('tools.intro'));
  for (const group of discoveryGroups) {
    const entries = catalog.filter((item) => item.id !== 'uptime-kuma' && entryGroup(item) === group && entryLaunchable(item, config));
    if (!entries.length) continue;
    const section = element('section', 'section');
    const label = discoveryGroupLabel(group, t);
    section.append(element('h2', '', label));
    section.append(renderCatalogList(entries, language, config, t, { ariaLabel: label, headingLevel: 3, processingNote: 'summary', showSource: true }));
    main.append(section);
  }
  return main;
}

function renderPrivacy(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const redlibSections: Array<[TranslationKey, TranslationKey]> = redlibConfigured(config)
    ? [
        ['privacy.redlib.challenge.title', 'privacy.redlib.challenge.body'],
        ['privacy.redlib.upstream.title', 'privacy.redlib.upstream.body'],
        ['privacy.redlib.logs.title', 'privacy.redlib.logs.body'],
      ]
    : [['privacy.redlib.title', 'privacy.redlib.disabled']];

  const main = prosePage(t('privacy.title'), t('privacy.intro'), [
    ['privacy.portal.title', 'privacy.portal.body'],
    ['privacy.localData.title', 'privacy.localData.body'],
    ['privacy.local.title', 'privacy.local.body'],
    ['privacy.tools.title', 'privacy.tools.body'],
    ['privacy.search.title', 'privacy.search.body'],
    ...redlibSections,
    ['privacy.translation.title', 'privacy.translation.body'],
    ['privacy.notifications.title', 'privacy.notifications.body'],
    ['privacy.sharing.title', 'privacy.sharing.body'],
    ['privacy.logs.title', 'privacy.logs.body'],
    ['privacy.storage.title', 'privacy.storage.body'],
  ], t);
  const providers = policySection(t('privacy.providers.title'), t('privacy.providers.body'));
  const sources = element('ul');
  for (const [label, href] of [
    ['Cloudflare DNS', 'https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/'],
    ['Cloudflare HTTPS', 'https://developers.cloudflare.com/dns/proxy-status/'],
    ['Cloudflare STUN / TURN', 'https://developers.cloudflare.com/realtime/turn/faq/'],
    ['Quad9 DNS', 'https://quad9.net/privacy/policy/'],
    ['OpenStreetMap', 'https://osmfoundation.org/wiki/Privacy_Policy'],
    ['Photon', 'https://github.com/komoot/photon#demo-server'],
    ['FOSSGIS', 'https://routing.openstreetmap.de/about.html'],
    ['DeepL', 'https://www.deepl.com/en/privacy'],
    ['DuckDuckGo / Microsoft', 'https://duckduckgo.com/duckduckgo-help-pages/results/translation'],
    ['Google', 'https://policies.google.com/privacy'],
    ['Yandex', 'https://yandex.com/legal/confidential/en/'],
  ] as const) {
    const item = element('li'); item.append(externalLink(href, label)); sources.append(item);
  }
  providers.append(sources); main.append(providers);
  main.append(policySection(t('transparency.field.retention'), t('privacy.kinds')));
  const table = element('table', 'retention-table');
  const head = element('thead'); const headings = element('tr');
  for (const text of [language === 'es' ? 'Servicio' : 'Service', t('transparency.field.retention')]) headings.append(element('th', '', text));
  head.append(headings); table.append(head);
  const body = element('tbody');
  const stateful = ['freshrss', 'privatebin', 'yopass', 'ntfy', 'pairdrop', 'wbo', 'cryptpad', 'actual', 'wakapi', 'rallly', 'pollaris', 'liberaforms', 'fmd'];
  for (const entry of catalog.filter(entry => stateful.includes(entry.id) && serviceConfigured(config, entry))) {
    const row = element('tr'); const name = element('td');
    const link = element('a', '', localized(entry.name, language)); link.href = `${routePath('transparency', language)}#privacy-${entry.id}`;
    name.append(link); row.append(name, element('td', '', localized(entry.retention, language))); body.append(row);
  }
  table.append(body); const scroll = element('div', 'table-scroll'); scroll.append(table); main.append(scroll);
  const leaving = element('a', 'text-link', t('yourData.title')); leaving.href = routePath('your-data', language); main.append(leaving);
  return main;
}

async function renderToolPage(id: string, language: Language, config: PublicConfig, t: Translate): Promise<HTMLElement> {
  const entry = catalogEntry(id);
  if (!entry) return prosePage(t('common.notFound.title'), t('common.notFound.body'), [], t);
  const main = pageHeader(localized(entry.name, language), localized(entry.description, language), 'tool-page');
  const disclosure = element('section', 'tool-disclosure');
  append(disclosure, privacyLabels(entry.labels, t), element('p', '', localized(entry.dataFlow, language)));
  if (entry.upstreamSourceUrl) {
    const sourceText = entry.upstreamProject
      ? `${t('software.upstreamSource')}: ${entry.upstreamProject}`
      : t('software.upstreamSource');
    disclosure.append(externalLink(entry.upstreamSourceUrl, sourceText));
  }
  main.append(disclosure);
  let tool: HTMLElement;
  if (id === 'private-router') tool = (await import('../tools/private-router')).renderPrivateRouter(t, config);
  else tool = element('p', 'notice', t('tool.error.generic'));
  main.append(tool);
  return main;
}

// The browser bundle and server can be rebuilt independently.
function recordedVersion(entry: CatalogEntry, t: Translate): string {
  return entry.id === 'yopass'
    ? t('transparency.yopassVersion').replace('{server}', entry.installedVersion).replace('{web}', yopassWeb.version)
    : entry.installedVersion;
}

function renderTransparency(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('transparency.title'), '');
  const tests = element('a', 'text-link', t('meta.experiments.title'));
  tests.href = routePath('experiments', language);
  main.append(tests);
  main.append(infoSection(t('transparency.why.title'), t('transparency.why.body')));
  if (config.supportUrl) main.append(infoSection(t('transparency.model.title'), t('transparency.model.body')));
  main.append(infoSection(t('transparency.development.title'), t('transparency.development.body'),
    externalLink('https://github.com/mycelibre/utilibre/releases', t('transparency.release'))));
  const infrastructure = infoSection(t('transparency.infrastructure.title'), t('transparency.infrastructure.body'));
  const diagram = element('pre', 'architecture-diagram', t('transparency.infrastructure.diagram'));
  infrastructure.append(diagram);
  if (config.publicStatusUrl) infrastructure.append(externalLink(config.publicStatusUrl, t('transparency.monitor')));
  main.append(infrastructure, policySection(t('hosting.title'), t('hosting.body')));
  const reliability = policySection(t('frontends.title'), `${t('frontends.body')}\n\n${t('frontends.cache')}`);
  const statusLink = element('a', 'text-link', t('nav.status')); statusLink.href = routePath('status', language); reliability.append(statusLink);
  main.append(reliability);
  const inventory = element('section', 'section');
  inventory.append(element('h2', '', t('transparency.catalog.title')));
  inventory.append(element('p', '', t('transparency.inventoryNote')), element('p', '', t('transparency.logNote')));
  for (const entry of catalog.filter((entry) => !entry.id.startsWith('omni-') && entry.id !== 'whisper-web')) {
    const details = element('details', 'inventory-entry');
    details.id = `privacy-${entry.id}`;
    const summary = element('summary');
    append(summary, element('span', '', localized(entry.name, language)), privacyLabels(entry.labels, t));
    details.append(summary);
    if (retiredAccounts.has(entry.providerId)) {
      summary.append(element('span', '', accessText(entry, language)));
      details.append(element('p', '', accountRecoveryText(entry, language)));
    }
    let version = recordedVersion(entry, t);
    if (entry.id === 'searxng' && config.searxngDeployedVersion) version = `${config.searxngDeployedVersion} + ${t('transparency.logRedaction')}`;
    if (entry.id === 'privatebin' && config.privatebinDeployedVersion) version = config.privatebinDeployedVersion;
    if (entry.id === 'uptime-kuma') version = `${t('transparency.monitorVersion')} (${version})`;
    const list = element('dl', 'result-list result-list-wide');
    append(list,
      ...privacyAnswers(entry, language).map(([question, answer]) => dataRow(question, answer)),
      dataRow(t('transparency.field.upload'), entry.filesUploaded ? t('transparency.yes') : t('transparency.no')),
      dataRow(t('transparency.field.upstream'), entry.upstreamServices.join(', ') || t('transparency.noUpstream')),
      dataRow(t('transparency.field.project'), entry.upstreamProject || t('transparency.portalProject')),
      dataRow(t('transparency.field.license'), licenseText(entry.license, language)),
      dataRow(t('transparency.field.version'), version),
      dataRow(t('transparency.field.modified'), entry.modified ? t('transparency.yes') : t('transparency.no')),
    );
    details.append(list);
    if (entry.upstreamSourceUrl) details.append(externalLink(entry.upstreamSourceUrl, entry.upstreamSourceUrl));
    inventory.append(details);
  }
  main.append(inventory);
  if (config.supportUrl) {
    const link = externalLink(localizedSupportUrl(config.supportUrl, language), t('support.link'));
    main.append(infoSection(t('support.title'), t('support.body'), link));
  }
  return main;
}

function renderAcceptable(config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('acceptable.title'), t('acceptable.intro'));
  const section = element('section', 'prose section');
  section.append(element('p', '', t('acceptable.list')));
  if (config.contactUrl) section.append(externalLink(config.contactUrl, t('acceptable.contact')));
  main.append(section, abuseSection(t), policySection(t('acceptable.expectations.title'), t('acceptable.expectations.body')));
  return main;
}

function renderSupport(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('support.title'), t('support.body'));
  const section = element('section', 'section');
  section.append(element('p', '', t('support.conditions')));
  section.append(externalLink(localizedSupportUrl(config.supportUrl, language), t('support.link'), 'button'));
  section.append(element('p', '', t('support.privacy')));
  main.append(section);
  const upstreamLink = element('a', 'text-link', t('support.upstream.link'));
  upstreamLink.href = routePath('software', language);
  main.append(infoSection(t('support.upstream.title'), t('support.upstream.body'), upstreamLink));
  const funding = element('details', 'section funding-details');
  funding.append(element('summary', '', language === 'es' ? 'Sobre los costos de alojamiento' : 'About the hosting costs'), element('p', '', language === 'es'
    ? 'El servidor y los servicios compartidos cuestan aproximadamente $300 al mes. Utilibre usa una máquina virtual y algunos servicios de apoyo, no todo el servidor. Los aportes ayudan a sostener esa infraestructura compartida.'
    : 'The server and shared services cost about $300 a month. Utilibre uses one virtual machine and a few supporting services, not the whole server. Contributions help sustain that shared infrastructure.'));
  funding.id = 'funding';
  funding.append(element('p', '', language === 'es'
    ? 'El costo es una estimación del operador para el conjunto, no una factura atribuida por completo a Utilibre. Su parte todavía no se calculó por separado. Liberapay muestra la información de los aportes; no usamos contadores ni metas de recaudación en este sitio.'
    : 'The cost is the operator’s estimate for the whole setup, not an expense attributed entirely to Utilibre. Its share has not been calculated separately. Contribution information is available on Liberapay; this site has no fundraising counters or targets.'));
  main.append(funding);
  const maintenance = infoSection(language === 'es' ? 'Mejoras recientes' : 'Recent improvements', language === 'es' ? 'Octubre de 2026 · Cambios para que sea más fácil terminar una tarea.' : 'October 2026 · Changes that make it easier to finish a task.');
  maintenance.id = 'maintenance';
  const notes = element('ul');
  for (const text of language === 'es' ? [
    'La búsqueda prioriza el nombre de la tarea: PDF y OCR aparece antes que menciones de PDF en otros formatos de exportación.',
    'Podés guardar herramientas desde el catálogo y buscar dentro del selector de Mi Utilibre.',
    'Las guías explican cómo guardar el PDF desde el diálogo de impresión; los controles sin conexión del QR siguen el idioma elegido.',
  ] : [
    'Search prioritizes task names: PDF and OCR appears before incidental PDF export mentions.',
    'You can save tools from the catalogue and search the My Utilibre picker.',
    'Guides explain saving a PDF from the print dialog; QR offline controls follow the selected language.',
  ]) notes.append(element('li', '', text));
  maintenance.append(notes); main.append(maintenance);
  const contributions = infoSection(t('support.contribute.title'), t('support.contribute.body'));
  const contributionLinks = element('div', 'guide-links');
  contributions.append(contributionLinks);
  if (config.contactUrl) contributionLinks.append(externalLink(config.contactUrl, t('support.contribute.report')));
  if (config.publicFormsUrl && config.enabledServices.includes('liberaforms')) {
    contributionLinks.append(externalLink(new URL('feedback', config.publicFormsUrl).href, t('support.contribute.feedback')));
    contributions.append(element('p', '', t('support.contribute.privacy')));
  }
  const guides = element('a', 'text-link', t('support.contribute.guide')); guides.href = routePath('guides', language); contributions.append(guides); main.append(contributions);
  return main;
}

function renderStatus(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('status.title'), t('status.intro'));
  const section = element('section', 'section');
  const list = element('div', 'status-list');
  const message = element('p', 'status-message', t('status.loading'));
  message.setAttribute('role', 'status');
  const refresh = element('button', 'button button-secondary', t('status.refresh'));
  refresh.type = 'button';
  const method = element('details', 'status-method');
  append(method, element('summary', '', t('status.methodTitle')), element('p', '', t('status.method')));
  append(section, message, refresh, list, method);
  main.append(section);
  function show(states: Map<string, StatusObservation | undefined>): void {
      list.replaceChildren();
      for (const entry of reviewedServices) {
        if (!config.enabledServices.includes(entry.id) && !config.listedServices.includes(entry.id)) continue;
        const configured = serviceConfigured(config, entry);
        const observed = states.get(entry.id)?.status ?? 'unknown';
        const state = configured ? moreSevereStatus(entry.operationalStatus, observed) : 'not-deployed';
        list.append(statusItem(localized(entry.name, language), state, t));
      }
  }
  let previous = '';
  let last: ReturnType<typeof readStatusReport>;
  let expiry: ReturnType<typeof setTimeout>;
  const ageRows = () => {
    clearTimeout(expiry);
    if (!last || !main.isConnected) return;
    const now = Date.now();
    if (now < last.checkedAt || now > last.expires) {
      last = undefined;
      show(new Map());
      message.textContent = [language === 'es' ? 'Resultados vencidos. Actualizá el estado.' :
        'Results expired. Refresh the status.', previous].join(' ');
      return;
    }
    let next = last.expires;
    for (const [id, observation] of last.states) {
      if (!observation || now > observation.deadline) last.states.delete(id);
      else next = Math.min(next, observation.deadline);
    }
    show(last.states);
    expiry = setTimeout(ageRows, Math.max(1, next - Date.now() + 1));
  };
  if (typeof window !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange',ageRows);
    window.addEventListener('pageshow',ageRows);
    const cleanup = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      if (main.isConnected) return;
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange',ageRows);
      window.removeEventListener('pageshow',ageRows);
      cleanup?.disconnect();
    });
    cleanup?.observe(document,{childList:true,subtree:true});
  }
  let current: AbortController | undefined;
  const load = async (): Promise<void> => {
    current?.abort();
    const controller = new AbortController();
    current = controller;
    const { signal } = controller;
    const finishAction = disableActionButton(refresh);
    const timeout = setTimeout(() => controller.abort(), 26000);
    const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      if (!main.isConnected) controller.abort();
    });
    observer?.observe(document, { childList: true, subtree: true });
    message.textContent = t('status.loading');
    try {
      const response = await fetch('/_portal/status', { credentials: 'omit', cache: 'no-store', signal });
      if (!response.ok) throw new Error('status');
      const report = readStatusReport(await response.json());
      if (current !== controller) return;
      if (signal.aborted || !report) throw new Error('stale');
      last = report;
      previous = t('status.checked') + ': ' + new Date(report.checkedAt).toLocaleString(language);
      message.textContent = previous;
      if (main.isConnected) ageRows(); else show(report.states);
    } catch {
      if (current === controller) {
        last = undefined;
        clearTimeout(expiry);
        show(new Map());
        message.textContent = [t('status.error'), previous].filter(Boolean).join(' ');
      }
    } finally {
      clearTimeout(timeout);
      observer?.disconnect();
      if (current === controller) finishAction();
    }
  };
  refresh.addEventListener('click', () => { void load(); });
  void load();
  return main;
}

function moreSevereStatus(declared: OperationalStatus, observed: OperationalStatus): OperationalStatus {
  if (observed === 'unknown') return declared === 'operational' ? 'unknown' : declared;
  const severity: Record<OperationalStatus, number> = {
    operational: 0,
    degraded: 1,
    maintenance: 2,
    unavailable: 3,
    'not-deployed': 4,
    unknown: 5,
  };
  return severity[declared] >= severity[observed] ? declared : observed;
}

const observedStatuses = new Set<OperationalStatus>(['operational', 'degraded', 'unavailable', 'maintenance']);

type StatusObservation = { status: OperationalStatus; deadline: number };
const reportLifetime = 120000;

function statusLifetime(id: string): number {
  if (id === 'redlib') return 36 * 3600000;
  if (id === 'mumble') return 10 * 60000;
  if (id === 'priviblur') return 15 * 60000;
  return reportLifetime;
}

function observationTime(value: unknown, id?: string): number {
  if (typeof value !== 'string') return NaN;
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return NaN;
  const utc = new Date(at).toISOString();
  // The two browsing checks also accept whole-second UTC receipts.
  const reader = id === 'redlib' || id === 'priviblur';
  return value === utc || (reader && value === utc.replace('.000Z', 'Z')) ? at : NaN;
}

function readStatusReport(payload: unknown) {
  if (!payload || typeof payload !== 'object') return;
  const report = payload as { checkedAt?: unknown; services?: unknown };
  const checkedAt = observationTime(report.checkedAt);
  const now = Date.now();
  const expires = checkedAt + reportLifetime;
  if (!Number.isFinite(checkedAt) || checkedAt > now || now > expires || !Array.isArray(report.services)) return;
  const states = new Map<string, StatusObservation | undefined>();
  for (const item of report.services) {
    if (!item || typeof item !== 'object') continue;
    const { id, status, checkedAt: time } = item as { id?: unknown; status?: unknown; checkedAt?: unknown };
    if (typeof id !== 'string') continue;
    // Even an undated or unrecognized second result makes this ID ambiguous.
    const at = observationTime(time, id);
    const deadline = at + statusLifetime(id);
    const valid = !states.has(id) && at <= checkedAt && now <= deadline && observedStatuses.has(status as OperationalStatus);
    states.set(id, valid ? { status: status as OperationalStatus, deadline } : undefined);
  }
  return { checkedAt, expires, states };
}

function renderSoftware(language: Language, config: PublicConfig, t: Translate): HTMLElement {
  const main = pageHeader(t('software.title'), t('software.intro'));
  main.classList.add('software-page');
  if (config.sourceCodeUrl) {
    const actions = element('div', 'software-actions');
    actions.append(externalLink(config.sourceCodeUrl, t('software.source'), 'button'));
    main.querySelector('.page-header')?.append(actions);
  }
  const legalDocuments = element('ul', 'software-documents');
  const licenseItem = element('li');
  const licenseLink = element('a', 'text-link', t('software.documents.license'));
  licenseLink.href = '/legal/LICENSE.txt';
  licenseItem.append(licenseLink);
  const noticesItem = element('li');
  const noticesLink = element('a', 'text-link', t('software.documents.notices'));
  noticesLink.href = '/legal/THIRD_PARTY_NOTICES.txt';
  noticesItem.append(noticesLink);
  legalDocuments.append(licenseItem, noticesItem);
  main.append(infoSection(t('software.documents.title'), t('software.documents.body'), legalDocuments));
  const groups = [
    { id: 'portal', label: t('software.group.portal') },
    { id: 'hosted', label: t('software.group.hosted') },
    { id: 'infrastructure', label: t('software.group.infrastructure') },
    { id: 'browser', label: t('software.group.browser') },
    { id: 'build', label: t('software.group.build') },
  ] as const;
  type SoftwareGroup = (typeof groups)[number]['id'];
  type SoftwareItem = {
    group: SoftwareGroup;
    name: string;
    version: string;
    license: string;
    upstream?: string;
    modifiedSource?: string;
    webSource?: string;
    modification: string;
    purpose: string;
  };
  const inventory: SoftwareItem[] = [
    { group: 'portal', name: t('software.portalName'), version: '0.1.0', license: 'AGPL-3.0-or-later', upstream: config.sourceCodeUrl, modifiedSource: config.publicPdfUrl ? new URL(`/utilibre-source/utilibre-integration.tar.gz?revision=${encodeURIComponent(config.sourceCodeUrl)}`, config.publicPdfUrl).href : undefined, modification: t('software.original'), purpose: t('software.purpose.portal') },
    { group: 'portal', name: 'Node.js / Alpine Linux', version: '24.21.0 / 3.24.2', license: 'MIT / component-specific', upstream: 'https://github.com/nodejs/node/tree/v24.21.0', modification: t('software.notModified'), purpose: t('software.purpose.node') },
    { group: 'hosted', name: 'SearXNG', version: config.searxngDeployedVersion || '2026.10.7-6671d89be', license: 'AGPL-3.0-or-later', upstream: 'https://github.com/searxng/searxng', modification: t('software.modified'), modifiedSource: config.sourceCodeUrl, purpose: t('software.purpose.searxng') },
    { group: 'infrastructure', name: 'Valkey', version: '9.1.1-alpine', license: 'BSD-3-Clause', upstream: 'https://github.com/valkey-io/valkey/tree/9.1.1', modification: t('software.notModified'), purpose: t('software.purpose.valkey') },
    { group: 'hosted', name: 'Redlib', version: reviewedFossProviders.redlib.installedVersion, license: 'AGPL-3.0-only', upstream: reviewedFossProviders.redlib.reviewedSourceUrl, modification: t('software.modified'), modifiedSource: config.sourceCodeUrl, purpose: t('software.purpose.redlib') },
    { group: 'hosted', name: 'Anubis', version: '1.27.0', license: 'MIT', upstream: 'https://github.com/TecharoHQ/anubis/tree/v1.27.0', modification: t('software.imageUnmodifiedConfigured'), modifiedSource: config.sourceCodeUrl, purpose: t('software.purpose.anubis') },
    { group: 'hosted', name: 'FreshRSS', version: reviewedFossProviders.freshrss.installedVersion, license: 'AGPL-3.0-only', upstream: reviewedFossProviders.freshrss.reviewedSourceUrl, modification: t('software.modified'), modifiedSource: config.publicPdfUrl ? new URL('/utilibre-source/freshrss-utilibre.tar.gz', config.publicPdfUrl).href : undefined, purpose: t('software.purpose.freshrss') },
    { group: 'hosted', name: 'PrivateBin', version: config.privatebinDeployedVersion || '2.1.1', license: 'Zlib', upstream: 'https://github.com/PrivateBin/PrivateBin', modification: t('software.modified'), modifiedSource: config.sourceCodeUrl, purpose: t('software.purpose.privatebin') },
    { group: 'infrastructure', name: 'RSSHub', version: '40aca954', license: 'AGPL-3.0-only', upstream: 'https://github.com/DIYgod/RSSHub/tree/40aca9548e99eefd519ff7abbb937560fc037c95', modification: t('software.notModified'), purpose: t('software.purpose.rsshub') },
    { group: 'infrastructure', name: 'PostgreSQL', version: '17.11-alpine', license: 'PostgreSQL License', upstream: 'https://github.com/postgres/postgres', modification: t('software.notModified'), purpose: t('software.purpose.postgresql') },
    { group: 'browser', name: 'Verify (Content Credentials)', version: reviewedFossProviders.c2pa.installedVersion, license: 'Apache-2.0', upstream: reviewedFossProviders.c2pa.reviewedSourceUrl, modification: t('software.modified'), modifiedSource: config.sourceCodeUrl, purpose: localized(catalogEntry('c2pa')!.description, language) },
    { group: 'browser', name: 'OpenTimestamps', version: reviewedFossProviders.opentimestamps.installedVersion, license: 'ISC', upstream: reviewedFossProviders.opentimestamps.reviewedSourceUrl, modification: t('software.modified'), modifiedSource: config.sourceCodeUrl, purpose: localized(catalogEntry('opentimestamps')!.description, language) },
    { group: 'browser', name: 'Newsreader', version: '5.3.0 package', license: 'OFL-1.1', upstream: 'https://github.com/productiontype/Newsreader', modification: t('software.notModified'), purpose: t('software.purpose.fonts') },
    { group: 'browser', name: 'Atkinson Hyperlegible Next', version: '5.3.0 package', license: 'OFL-1.1', upstream: 'https://github.com/googlefonts/atkinson-hyperlegible-next', modification: t('software.notModified'), purpose: t('software.purpose.fonts') },
    { group: 'build', name: 'Vite', version: '8.3.7', license: 'MIT', upstream: 'https://github.com/vitejs/vite', modification: t('software.notModified'), purpose: t('software.purpose.vite') },
    { group: 'build', name: 'TypeScript', version: '6.0.3', license: 'Apache-2.0', upstream: 'https://github.com/microsoft/TypeScript', modification: t('software.notModified'), purpose: t('software.purpose.typescript') },
  ];
  for (const entry of reviewedServices.filter((entry) => serviceConfigured(config, entry))) {
    if (inventory.some((item) => item.name === entry.upstreamProject)) continue;
    const baseUrl = entry.configUrlKey ? (config as unknown as Record<string, string>)[entry.configUrlKey] : '';
    inventory.push({
      group: 'hosted', name: entry.upstreamProject, version: recordedVersion(entry, t),
      webSource: entry.id === 'yopass' && config.publicPdfUrl
        ? new URL('/utilibre-source/' + yopassWeb.archive, config.publicPdfUrl).href : undefined,
      license: entry.license, upstream: entry.id === 'yopass' ? reviewedFossProviders.yopass.reviewedSourceUrl : entry.upstreamSourceUrl,
      modification: t(entry.modified ? 'software.modified' : 'software.configured'),
      modifiedSource: ['structables', 'texlyre', 'librespeed', 'addy', 'trip', 'donetick', 'beaverhabits', 'projects', 'kokoro-web', 'family-chess', 'knit', 'newton', 'autoredact', 'gravity', 'rustpad', 'moocup', 'one-file-core', 'tiddlywiki', 'newsletters', 'lrclib', 'translite', 'cryptpad', 'liberaforms', 'galene', 'ittools', 'fmd', 'reactive-resume', 'drawdb', 'bookbinder', 'moodist', 'sketchforge', 'chartdb', 'spliit', 'wishlist', 'kitchenowl', 'bytestash', 'openresume', 'calino', 'chitchatter', 'gathio', 'link-cleaner', 'razzia', 'chhoto', 'unfurl', '13ft'].includes(entry.id) && config.publicPdfUrl
        ? new URL(`/utilibre-source/${entry.id === 'ittools' ? 'it-tools' : entry.id}-utilibre.tar.gz${['newsletters', 'chhoto', 'lrclib', 'translite'].includes(entry.id) ? '?revision=' + encodeURIComponent(entry.installedVersion) : ''}`, config.publicPdfUrl).href
        : ((entry.labels.includes('local') && !entry.labels.includes('server')) || ['candlr','bookplate'].includes(entry.id)) && baseUrl
        ? new URL('/utilibre-source/', baseUrl).href : config.sourceCodeUrl,
      purpose: localized(entry.description, language),
    });
  }
  const jump = element('nav', 'software-jump');
  jump.setAttribute('aria-label', t('software.jump'));
  for (const group of groups) {
    const link = element('a', '', group.label);
    link.href = `#software-${group.id}`;
    jump.append(link);
  }
  main.append(jump);
  for (const group of groups) {
    const section = element('section', 'section software-group');
    const heading = element('h2', '', group.label);
    heading.id = `software-${group.id}`;
    heading.tabIndex = -1;
    section.append(heading);
    const list = element('div', 'software-list');
    for (const itemData of inventory.filter((item) => item.group === group.id)) {
      const item = element('article', 'software-item');
      append(
        item,
        element('h3', '', itemData.name),
        element('p', '', `${itemData.version} · ${licenseText(itemData.license, language)}`),
        element('p', '', `${t('software.purposeLabel')}: ${itemData.purpose}`),
        element('p', 'software-modification', itemData.modification),
      );
      const sources = element('div', 'software-sources');
      if (itemData.upstream) sources.append(externalLink(itemData.upstream, `${t('software.upstreamSource')}: ${itemData.name}`));
      if (itemData.modifiedSource && itemData.modifiedSource !== itemData.upstream) {
        sources.append(externalLink(itemData.modifiedSource, `${t('software.modifiedSource')}: ${itemData.name}`));
      }
      if (itemData.webSource) sources.append(externalLink(itemData.webSource, t('software.yopassSource')));
      if (sources.childElementCount) item.append(sources);
      list.append(item);
    }
    section.append(list);
    main.append(section);
  }
  return main;
}

function renderLabelGuide(t: Translate): HTMLElement {
  const main = pageHeader(t('labels.title'), t('labels.intro'));
  const section = element('section', 'section');
  section.append(privacyLabels(['local', 'server', 'proxy', 'external'], t, true));
  main.append(section);
  return main;
}

function renderNotFound(language: Language, t: Translate): HTMLElement {
  const main = pageHeader(t('common.notFound.title'), t('common.notFound.body'), 'not-found-page');
  const header = main.querySelector('.page-header');
  header?.prepend(element('p', 'ledger-guideword not-found-code', '404'));
  header?.append(element('p', 'not-found-aside', t('common.notFound.aside')));
  const actions = element('div', 'guide-actions');
  const link = element('a', 'button', t('common.notFound.back'));
  link.href = routePath('home', language);
  const guides = element('a', 'button button-secondary', t('common.notFound.guides'));
  guides.href = routePath('guides', language);
  append(actions, link, guides);
  main.append(actions);
  return main;
}

function prosePage(title: string, intro: string, sections: Array<[TranslationKey, TranslationKey]>, t: Translate, suppressDuplicate = false): HTMLElement {
  const main = pageHeader(title, intro);
  for (const [heading, body] of sections) {
    const headingText = suppressDuplicate && t(heading) === title ? '' : t(heading);
    main.append(infoSection(headingText, t(body)));
  }
  return main;
}

function pageContainer(className = ''): HTMLElement {
  const main = element('main', `page-shell ${className}`.trim());
  main.id = 'main-content';
  main.tabIndex = -1;
  return main;
}

function pageHeader(title: string, intro: string, className = ''): HTMLElement {
  const main = pageContainer(className);
  const header = element('header', 'page-header');
  append(header, element('h1', '', title), intro ? element('p', 'hero-lead', intro) : null);
  main.append(header);
  return main;
}

function infoSection(title: string, body: string, extra?: HTMLElement): HTMLElement {
  const section = element('section', 'section prose');
  append(section, title ? element('h2', '', title) : null, element('p', '', body), extra);
  return section;
}

function discoveryState(searchParams: URLSearchParams): CatalogDiscoveryState {
  const query = (searchParams.get('q') ?? '').trim().slice(0, 160);
  const group = normalizeGroup(searchParams.get('group'));
  const candidate = searchParams.get('view') as CatalogView;
  // Keep old bookmarks useful after retiring the separate pilot section.
  const view = candidate === 'pilots' ? 'all' : catalogViews.includes(candidate) ? candidate : query ? 'all' : 'featured';
  return { query: query || undefined, group, view };
}

function catalogUrl(language: Language, state: CatalogDiscoveryState): string {
  const params = new URLSearchParams();
  if (state.query?.trim()) params.set('q', state.query.trim());
  if (state.group) params.set('group', state.group);
  if (state.view && state.view !== 'featured') params.set('view', state.view);
  const query = params.toString();
  return `${routePath('home', language)}${query ? `?${query}` : ''}#catalog`;
}

function discoveryGroupLabel(group: DiscoveryGroup, t: Translate): string {
  const keys: Record<DiscoveryGroup, TranslationKey> = {
    documents: 'discovery.documents', creative: 'discovery.creative', sharing: 'discovery.sharing', data: 'discovery.data',
    files: 'discovery.files',
    find: 'discovery.find',
    reading: 'discovery.reading',
    media: 'discovery.media',
    privacy: 'discovery.privacy',
    design: 'discovery.design',
    planning: 'discovery.planning',
    'text-data': 'discovery.textData',
    'feeds-monitoring': 'discovery.feeds',
  };
  return t(keys[group]);
}

function catalogStateLabel(state: CatalogDiscoveryState, t: Translate): string {
  if (state.query?.trim()) return t('home.catalog.searchLabel');
  if (state.group) return discoveryGroupLabel(state.group, t);
  return t(`home.catalog.${state.view || 'featured'}`);
}

function catalogStateCode(state: CatalogDiscoveryState, language: Language): string {
  if (state.query?.trim()) return 'Q';
  if (state.group) return String(discoveryGroups.indexOf(state.group) + 1).padStart(2, '0');
  if (state.view === 'all') return language === 'es' ? 'TODO' : 'ALL';
  return '00';
}

function deployedEntries(config: PublicConfig): CatalogEntry[] {
  return catalog.filter((entry) => entry.kind === 'service' && entryLaunchable(entry, config));
}

function redlibConfigured(config: PublicConfig): boolean {
  const redlib = catalogEntry('redlib');
  return Boolean(redlib && serviceConfigured(config, redlib));
}

function statusItem(name: string, state: OperationalStatus, t: Translate): HTMLElement {
  const item = element('article', 'status-item');
  append(item, element('h2', '', name), element('span', `status-pill status-${state}`, t(`status.${state}` as TranslationKey)));
  return item;
}

function dataRow(term: string, value: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  append(fragment, element('dt', '', term), element('dd', '', value));
  return fragment;
}

function externalLink(href: string, text: string, className = 'text-link'): HTMLAnchorElement {
  const link = element('a', className, text);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

export function pageMeta(route: Route, config: PublicConfig, t: Translate): { title: string; description: string; robots: string } {
  if (route.page === 'task') {
    const task = tasks.find(item => item.id === route.taskId);
    return { title: task?.title[route.language] || t('common.notFound.title'), description: task?.description[route.language] || '', robots: task ? 'index,follow' : 'noindex,nofollow' };
  }
  if (route.page === 'collection') {
    const collection = scenarioCollections.find(item => item.id === route.collectionId);
    return { title: collection?.title[route.language] || t('common.notFound.title'), description: collection?.description[route.language] || '', robots: collection ? 'index,follow' : 'noindex,nofollow' };
  }
  if (route.page === 'guide') {
    const copy = practicalGuides.find((guide) => guide.id === route.guideId)?.copy[route.language];
    return { title: copy?.seoTitle || copy?.title || t('common.notFound.title'), description: copy?.seoDescription || copy?.intro || '', robots: copy ? 'index,follow' : 'noindex,nofollow' };
  }
  if (route.page === 'tool') {
    const entry = route.toolId ? catalogEntry(route.toolId) : undefined;
    return { title: entry ? localized(entry.name, route.language) : t('common.notFound.title'), description: entry ? localized(entry.description, route.language) : t('common.notFound.body'), robots: 'noindex,nofollow' };
  }
  if (route.page === 'not-found' || (route.page === 'support' && !config.supportUrl)) {
    return { title: t('common.notFound.title'), description: t('common.notFound.body'), robots: 'noindex,nofollow' };
  }
  const key = route.page;
  const titleKey = `meta.${key}.title` as TranslationKey;
  let title: string;
  try { title = t(titleKey); } catch { title = config.projectName; }
  const descriptionKeys: Partial<Record<StaticPage, TranslationKey>> = {
    home: 'meta.home.description',
    services: 'services.intro',
    tools: 'tools.intro',
    about: 'about.body1',
    transparency: 'transparency.why.body',
    privacy: 'privacy.intro', security: 'meta.security.description', 'your-data': 'meta.your-data.description',
    acceptable: 'acceptable.intro', abuse: 'meta.abuse.description',
    support: 'support.body',
    status: 'status.intro',
    software: 'software.intro',
    labels: 'labels.intro',
    pdf: 'meta.pdf.description',
    qr: 'meta.qr.description',
    guides: 'meta.guides.description',
    experiments: 'meta.experiments.description', workshops: 'meta.workshops.description',
    select: 'meta.select.description',
    my: 'meta.my.description',
    offline: 'meta.offline.description',
  };
  const descriptionKey = descriptionKeys[route.page as StaticPage];
  const description = descriptionKey ? t(descriptionKey) : title;
  return { title, description, robots: staticRobots(route.page) };
}
