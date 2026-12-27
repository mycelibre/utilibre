import { tasks, taskPath } from './pages/task-index.ts';
import { catalog } from './catalog/catalog.ts';
import type { Language } from './i18n/index.ts';
import { practicalGuides, practicalGuidePath } from './pages/guide-index.ts';
import { scenarioCollections, collectionPath } from './pages/collection-index.ts';

export type StaticPage = 'home' | 'services' | 'tools' | 'about' | 'transparency' | 'privacy' | 'security' | 'abuse' | 'your-data' | 'acceptable' | 'support' | 'status' | 'software' | 'labels' | 'pdf' | 'qr' | 'guides' | 'my' | 'offline' | 'experiments' | 'workshops' | 'select' | 'not-found';
export interface Route { language: Language; page: StaticPage | 'tool' | 'guide' | 'collection' | 'task'; taskId?: string; toolId?: string; guideId?: string; collectionId?: string; }

const staticPaths: Record<Exclude<StaticPage, 'not-found'>, Record<Language, string>> = {
  home: { en: '', es: '' },
  services: { en: 'services', es: 'servicios' },
  tools: { en: 'tools', es: 'herramientas' },
  about: { en: 'about', es: 'acerca' },
  transparency: { en: 'transparency', es: 'transparencia' },
  security: { en: 'security', es: 'seguridad' },
  abuse: { en: 'abuse', es: 'denunciar-abuso' },
  'your-data': { en: 'your-data', es: 'tus-datos' },
  privacy: { en: 'privacy', es: 'privacidad' },
  acceptable: { en: 'acceptable-use', es: 'uso-aceptable' },
  support: { en: 'support', es: 'apoyar' },
  status: { en: 'status', es: 'estado' },
  software: { en: 'software', es: 'software' },
  labels: { en: 'privacy-labels', es: 'etiquetas-privacidad' },
  pdf: { en: 'pdf-tools', es: 'herramientas-pdf' },
  qr: { en: 'qr-codes', es: 'codigos-qr' },
  guides: { en: 'guides', es: 'guias' },
  my: { en: 'my-utilibre', es: 'mi-utilibre' },
  experiments: { en: 'privacy-tests', es: 'pruebas-de-privacidad' },
  workshops: { en: 'workshops', es: 'talleres' },
  select: { en: 'select', es: 'seleccion' },
  offline: { en: 'offline-tools', es: 'herramientas-sin-conexion' },
};

// The sitemap builder, initial HTML and client navigation share this policy.
export function staticRobots(page: StaticPage): string {
  return ['services', 'tools', 'status', 'not-found', 'select'].includes(page) ? 'noindex,nofollow' : 'index,follow';
}

export function parseRoute(pathname: string): Route | null {
  const parts = pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const language = parts.shift();
  if (language !== 'en' && language !== 'es') return null;
  const rest = parts.join('/');
  const task = tasks.find(item => item.paths[language] === rest);
  if (task) return { language, page: 'task', taskId: task.id };
  const collection = scenarioCollections.find(item => item.paths[language] === rest);
  if (collection) return { language, page: 'collection', collectionId: collection.id };
  const guide = practicalGuides.find((item) => item.paths[language] === rest);
  if (guide) return { language, page: 'guide', guideId: guide.id };
  for (const [page, paths] of Object.entries(staticPaths)) {
    if (paths[language] === rest) return { language, page: page as StaticPage };
  }
  const tool = catalog.find((entry) => entry.slug?.[language] === rest);
  return tool ? { language, page: 'tool', toolId: tool.id } : { language, page: 'not-found' };
}

export function availableRoute(route: Route, supportAvailable: boolean): Route {
  return route.page === 'support' && !supportAvailable
    ? { language: route.language, page: 'not-found' }
    : route;
}

export function feedPath(language: Language): string {
  return `/${language}/atom.xml`;
}

export function routePath(page: Exclude<StaticPage, 'not-found'>, language: Language): string {
  const suffix = staticPaths[page][language];
  return `/${language}/${suffix}${suffix ? '' : ''}`;
}

export function toolPath(id: string, language: Language): string {
  const entry = catalog.find((item) => item.id === id);
  return entry?.slug ? `/${language}/${entry.slug[language]}` : routePath('tools', language);
}

export function translatedPath(route: Route, language: Language): string {
  if (route.page === 'task') {
    const task = tasks.find(item => item.id === route.taskId);
    return task ? taskPath(task, language) : routePath('home',language);
  }
  if (route.page === 'collection') return collectionPath(route.collectionId || '', language);
  if (route.page === 'guide') return practicalGuidePath(route.guideId || '', language);
  if (route.page === 'tool' && route.toolId) return toolPath(route.toolId, language);
  if (route.page === 'tool') return routePath('tools', language);
  if (route.page === 'not-found') return routePath('home', language);
  return routePath(route.page, language);
}
