import type { CatalogEntry } from './catalog.ts';
import { reviewedFossProviders } from './upstreams.ts';

const provider = reviewedFossProviders.livecodes;

export const livecodesEntry: CatalogEntry = {
  id: 'livecodes',
  providerId: 'livecodes',
  kind: 'service',
  implementation: 'upstream-application',
  portalSurface: 'upstream-interface',
  category: 'service',
  discoveryGroup: 'text-data',
  configUrlKey: 'publicLivecodesUrl',
  name: { en: 'HTML editor with live preview · LiveCodes', es: 'Editor HTML con vista previa · LiveCodes' },
  description: {
    en: 'Edit HTML, CSS and JavaScript in your browser. See the result as you type and download a standalone HTML file.',
    es: 'Editá HTML, CSS y JavaScript en tu navegador. Mirá el resultado mientras escribís y descargá un archivo HTML independiente.',
  },
  launchLabel: { en: 'Open HTML editor', es: 'Abrir editor HTML' },
  bestFor: { en: 'Learning how a small web page works or making quick changes to a local HTML file.', es: 'Aprender cómo funciona una página web pequeña o ajustar un archivo HTML local.' },
  help: {
    en: 'Start with the sample or open an .html file from your device. Edit the HTML, CSS and JS tabs, check the preview and choose Download HTML to keep your work.',
    es: 'Empezá con el ejemplo o abrí un archivo .html de tu dispositivo. Editá las pestañas HTML, CSS y JS, revisá la vista previa y elegí Descargar HTML para conservar tu trabajo.',
  },
  limitation: {
    en: 'The preview supports plain HTML, CSS and JavaScript. External resources and form submissions are blocked inside the preview. Opening a downloaded file follows your browser’s normal rules.',
    es: 'La vista previa admite HTML, CSS y JavaScript. Bloquea los recursos externos y el envío de formularios. Al abrir el archivo descargado, se aplican las reglas habituales de tu navegador.',
  },
  labels: ['local'],
  filesUploaded: false,
  dataFlow: {
    en: 'Utilibre serves the editor and an isolated preview. Your browser reads local files, runs the code and creates the download. Cloudflare and the HTTPS edge receive requests for the application assets.',
    es: 'Utilibre sirve el editor y una vista previa aislada. Tu navegador lee los archivos locales, ejecuta el código y crea la descarga. Cloudflare y el acceso HTTPS reciben las solicitudes de los recursos de la aplicación.',
  },
  upstreamServices: ['Cloudflare HTTPS proxy', 'Hetzner hosting'],
  temporaryStorage: { en: 'The browser tab holds the active code. The static server has no document storage.', es: 'La pestaña del navegador conserva el código activo. El servidor de archivos estáticos no almacena documentos.' },
  retention: { en: 'Download your HTML before reloading or closing the editor. Remove downloaded copies from your device when you no longer need them.', es: 'Descargá el HTML antes de recargar o cerrar el editor. Borrá las copias descargadas de tu dispositivo cuando ya no las necesités.' },
  logging: { en: 'The application origin disables request logs. The public connection and hosting infrastructure can retain request metadata.', es: 'El servidor de la aplicación tiene desactivados los registros de solicitudes. La conexión pública y la infraestructura de alojamiento pueden conservar metadatos de solicitudes.' },
  license: provider.license,
  upstreamProject: provider.project,
  upstreamSourceUrl: provider.sourceUrl,
  installedVersion: provider.installedVersion,
  modified: true,
  operationalStatus: 'operational',
};
