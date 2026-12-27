import { isOfficialPortal, mastodon, projectProfiles, type PublicConfig } from './config';
import { translate } from './i18n';
import { pageMeta } from './pages/pages';
import { feedPath, routePath, translatedPath, type Route } from './routes';
import { practicalGuides } from './pages/guide-index';

// These records describe the publication and the two original photo guides.
// Browsers only need the identifiers. Resolving them is up to the reader.
const account = 'at://did:plc:ow2fsfayibo46qkav44yplfl/';
export function publicationUri(config: PublicConfig) {
  return isOfficialPortal(config) ? account + 'site.standard.publication/3n5m47s2mbhla' : '';
}

const photoDocuments = {
  en: account + 'site.standard.document/3n5m47s2mbila',
  es: account + 'site.standard.document/3n5m47s2mbjla',
};

// One source for browser navigation and the initial HTTP document. The origin
// comes from operator configuration, never Host/X-Forwarded-Host or a query.
export function pageSeo(route: Route, config: PublicConfig, search = '', fallbackOrigin = '') {
  const meta = pageMeta(route, config, (key) => translate(route.language, key));
  const origin = config.publicPortalOrigin || fallbackOrigin;
  const notFound = route.page === 'not-found' || (route.page === 'support' && !config.supportUrl);
  const params = new URLSearchParams(search);
  const filtered = route.page === 'home' && ['q', 'group', 'view'].some((key) => params.has(key));
  const robots = !config.publicPortalOrigin ? 'noindex,nofollow' : filtered ? 'noindex,follow' : meta.robots;
  const canonical = !notFound && origin ? new URL(translatedPath(route, route.language), origin).href : '';
  const alternates = !notFound && origin ? {
    en: new URL(translatedPath(route, 'en'), origin).href,
    es: new URL(translatedPath(route, 'es'), origin).href,
    'x-default': new URL(translatedPath(route, config.defaultLanguage), origin).href,
  } : {};
  const title = `${meta.title} | ${config.projectName}`;
  const publicPage = isOfficialPortal(config) && !search && route.page !== 'my' && robots === 'index,follow'
    && canonical && new URL(canonical).origin === config.publicPortalOrigin;
  const feed = publicPage
    ? { href: origin + feedPath(route.language), title: translate(route.language, 'footer.atom') }
    : null;
  const verificationUrl = publicPage ? mastodon.href : '';
  const editorial = ['guide', 'task', 'collection', 'pdf', 'qr'].includes(route.page);
  const fediverseCreator = publicPage && editorial ? mastodon.handle : '';
  const standardLink = publicPage && route.page === 'home'
    ? { rel: 'site.standard.publication', href: publicationUri(config) }
    : publicPage && route.page === 'guide' && route.guideId === 'photo'
      ? { rel: 'site.standard.document', href: photoDocuments[route.language] } : null;
  const publisher = publicPage && route.page === 'home' ? {
    '@type': 'Organization', '@id': `${origin}/#organization`, name: 'Utilibre', url: `${origin}/`,
    sameAs: projectProfiles.map(profile => profile.href),
  } : null;
  const image = origin ? route.page === 'collection'
    ? `${origin}/previews/collection-${route.collectionId}-${route.language}.png`
    : route.page === 'guide' && route.guideId === 'openresume' ? `${origin}/examples/cv/preview-${route.language}.png`
    : `${origin}/brand/png/icon-512.png` : '';
  const imageAlt = route.page === 'collection' ? `${meta.title} · ${route.language === 'es' ? 'ejemplo ficticio de práctica' : 'fictional practice example'}`
    : route.page === 'guide' && route.guideId === 'openresume' ? (route.language === 'es' ? 'Currículum de práctica con información ficticia' : 'Practice résumé with fictional information')
    : route.language === 'es' ? `Logo de ${config.projectName}` : `${config.projectName} logo`;
  const twitterCard = route.page === 'collection' ? 'summary_large_image' : 'summary';
  // Describe existing return links and headings. Private/noindex routes never
  // receive a breadcrumb graph, and there is no invented collection-index URL.
  const breadcrumbs = origin && canonical && (route.page === 'guide' || route.page === 'collection' || route.page === 'task') ? [
    { name: translate(route.language, 'nav.catalog'), item: new URL(routePath('home', route.language), origin).href },
    ...(route.page === 'guide' ? [{ name: translate(route.language, 'nav.guides'), item: new URL(routePath('guides', route.language), origin).href }] : []),
    { name: route.page === 'guide' ? practicalGuides.find(guide => guide.id === route.guideId)?.copy[route.language].title || meta.title : meta.title, item: canonical },
  ] : [];
  const structuredData = robots === 'index,follow' && canonical ? {
    '@context': 'https://schema.org',
    '@graph': [
      ...(route.page === 'home' ? [{ '@type': 'WebSite', '@id': `${origin}/#website`, url: `${origin}/`, name: config.projectName, inLanguage: ['en', 'es'],
        ...(publisher ? { publisher: { '@id': publisher['@id'] } } : {}) }] : []),
      { '@type': 'WebPage', '@id': canonical, url: canonical, name: title, description: meta.description, inLanguage: route.language, isPartOf: { '@id': `${origin}/#website` }, ...(breadcrumbs.length ? { breadcrumb: { '@id': `${canonical}#breadcrumb` } } : {}) },
      ...(breadcrumbs.length ? [{ '@type': 'BreadcrumbList', '@id': `${canonical}#breadcrumb`, itemListElement: breadcrumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })) }] : []),
      ...(publisher ? [publisher] : []),
    ],
  } : null;
  return { ...meta, title, robots, canonical, alternates, image, imageAlt, twitterCard, feed, verificationUrl, fediverseCreator, standardLink, structuredData };
}

// Safe even when an operator-provided name contains markup or script endings.
export function serializeStructuredData(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
