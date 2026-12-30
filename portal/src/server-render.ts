export { noticeActive } from './components/ntfy-maintenance';
import { renderScenarioCollection } from './pages/scenario-collections';
import { catalogEntry, localized } from './catalog/catalog';
import { element } from './utilities/dom';
import { parseHTML } from 'linkedom';
import { renderHeader, renderFooter } from './components/shell';
import { renderStaticPage } from './pages/pages';
import { renderAbuseReport } from './pages/abuse-report';
import { renderTaskGuide } from './pages/task-guides';
import { renderOfflineTools } from './pages/offline-tools';
import { renderTask } from './pages/task-page';
import { renderYourData } from './pages/your-data';
import { renderPracticalGuides } from './pages/practical-guides';
import { renderLearning } from './pages/learning';
export { atomFeed } from './updates';
import { renderSelect } from './pages/select';
import { renderMyUtilibre } from './pages/my-utilibre';
import { translate } from './i18n';
import type { PublicConfig } from './config';
import { routePath, type Route } from './routes';
export { parseRoute } from './routes';
export { pageSeo, publicationUri, serializeStructuredData } from './seo';

// This bundle stays OUTSIDE dist/ and is never served to visitors. LinkeDOM
// creates nodes only: no script execution, asset loading, or network requests.
// Rendering is synchronous so a document cannot leak across concurrent requests.
export function renderPublicShell(route: Route, config: PublicConfig, search = ''): string {
  const previous = globalThis.document;
  const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  globalThis.document = document;
  try {
    const t = (key: Parameters<typeof translate>[1]) => translate(route.language, key);
    const shell = document.createElement('div');
    shell.className = 'site-shell';
    let main: HTMLElement;
    if (route.page === 'tool' || route.page === 'status') {
      main = element('main', 'page-shell'); main.id = 'main-content'; main.tabIndex = -1;
      const entry = route.toolId ? catalogEntry(route.toolId) : undefined;
      main.append(element('h1', '', entry ? localized(entry.name, route.language) : t('status.title')));
      main.append(element('p', '', t('common.needsJavaScript')));
    } else if (route.page === 'guide' || route.page === 'guides') {
      main = renderPracticalGuides(route.language, config, route.guideId);
    } else if (route.page === 'collection') {
      main = renderScenarioCollection(route.collectionId!, route.language, config);
    } else if (route.page === 'pdf' || route.page === 'qr') {
      main = renderTaskGuide(route.page, route.language, config);
    } else if (route.page === 'offline') {
      main = renderOfflineTools(route.language, config);
    } else if (route.page === 'task') {
      main = renderTask(route.taskId!, route.language, config);
    } else if (route.page === 'experiments' || route.page === 'workshops') {
      main = renderLearning(route.page, route.language, t, config);
    } else if (route.page === 'select') {
      main = renderSelect(route.language);
    } else if (route.page === 'my') {
      main = renderMyUtilibre(route.language, config);
    } else if (route.page === 'your-data') main = renderYourData(route.language, t);
    else if (route.page === 'abuse') main = renderAbuseReport(route.language, t, { acceptable: routePath('acceptable', route.language), security: routePath('security', route.language) });
    else main = renderStaticPage(route, config, t, new URLSearchParams(search));
    shell.append(renderHeader(route, config, t, { search }), main, renderFooter(route, config, t));
    return shell.outerHTML;
  } finally {
    if (previous) globalThis.document = previous;
    else Reflect.deleteProperty(globalThis, 'document');
  }
}
