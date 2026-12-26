import { retiredAccounts } from '../catalog/existing-sign-in';
import { localExpiryNotice } from '../catalog/backup-notes';
import { catalogEntry } from '../catalog/catalog';
import { practicalGuides, practicalGuidePath } from './guide-index';
import type { Language } from '../i18n';
import { routePath } from '../routes';
import { element, type Translate } from '../utilities/dom';

import { guides, needsReview } from '../catalog/export-guides';

export function renderYourData(language: Language, t: Translate): HTMLElement {
  const es = language === 'es';
  const main = element('main', 'page-shell your-data-page'); main.id = 'main-content'; main.tabIndex = -1;
  const header = element('header', 'page-header your-data-header');
  header.append(element('h1', '', es ? 'Tus datos: exportar y borrar' : 'Your data: export and delete'));
  const introduction = element('div', 'your-data-introduction');
  introduction.append(element('p', 'page-intro', es
    ? 'Exportá tus datos importantes con regularidad y conservá una copia independiente. Una exportación puede no incluir todos los ajustes, archivos adjuntos, permisos o elementos del historial; cada guía indica su alcance. Protegé los archivos descargados que contengan información personal o confidencial.'
    : 'Export important data regularly and keep an independent copy. An export may not include every setting, attachment, permission, or part of the history; each guide lists its scope. Protect downloaded files containing personal or confidential information.'));
  introduction.append(element('p', 'your-data-instructions', es ? 'Elegí abajo el servicio que usás. Antes de borrar algo, descargá lo que necesitás y comprobá que podás abrirlo; cada guía explica también qué pasa con las copias compartidas y los respaldos.' : 'Choose your service below. Before deleting anything, download what you need and check that you can open it; each guide also explains what happens to shared copies and backups.'));
  header.append(introduction, element('p', 'your-data-review', es ? 'Cada procedimiento indica sus comprobaciones y fechas. Las notas de respaldos se actualizaron el 25 de diciembre de 2026. Los nombres de controles corresponden a las interfaces instaladas; algunos siguen en inglés.' : 'Each procedure states its checks and dates. Backup notes were updated on 25 December 2026. Control names refer to the installed interfaces; some remain in English.'));
  main.append(header);
  main.append(element('p', 'your-data-review', es
    ? 'Retiramos Donetick, KitchenOwl, Wakapi y Grist. También retiramos ByteStash, Candlr, Linkding, OpenGist, Penpot, Projects, Reactive Resume y TRIP. Quitá la conexión a Wakapi de tus editores. Conservá tus copias. Para pedir ayuda con datos guardados o su eliminación, escribí a admin@utilibre.org sin adjuntar archivos ni claves.'
    : 'Utilibre has retired Donetick, KitchenOwl, Wakapi and Grist. We also retired ByteStash, Candlr, Linkding, OpenGist, Penpot, Projects, Reactive Resume and TRIP. Disconnect Wakapi from your editors. Keep your exports. For help with stored data or deletion, email admin@utilibre.org without including files or keys.'));

  const table = element('table', 'retention-table');
  const head = element('thead'); const headers = element('tr');
  for (const label of [es ? 'Servicio' : 'Service', es ? 'Versión revisada' : 'Reviewed version', es ? 'Guía' : 'Guide']) headers.append(element('th', '', label));
  head.append(headers); table.append(head); const body = element('tbody');
  for (const guide of guides) {
    if (retiredAccounts.has(guide.id)) continue;
    const row = element('tr'); row.append(element('td', '', guide.name), element('td', '', guide.version));
    const cell = element('td'); const link = element('a', 'text-link', es ? 'Exportar y borrar' : 'Export and delete'); link.href = `#${guide.id}`; cell.append(link); row.append(cell); body.append(row);
  }
  for (const id of ['spliit', 'wishlist', 'opengist', 'linkding', 'vikunja', 'bytestash', 'calino', 'radicale', 'gathio', 'razzia', 'chhoto', 'newsletters', 'addy', 'projects', 'trip', 'family-chess', 'beaverhabits', 'wallabag', 'candlr', 'bookplate']) {
    const entry = catalogEntry(id); const guide = practicalGuides.find(item => item.tools.some(tool => tool.id === id));
    if (!entry || !guide || retiredAccounts.has(id)) continue;
    const row = element('tr'); row.append(element('td', '', entry.upstreamProject ?? id), element('td', '', entry.installedVersion ?? ''));
    const cell = element('td'); const link = element('a', 'text-link', es ? 'Guardar, exportar y borrar: alcance y pasos' : 'Save, export and delete: scope and steps'); link.href = practicalGuidePath(guide.id, language); cell.append(link); row.append(cell); body.append(row);
  }
  table.append(body); const scroll = element('div', 'table-scroll your-data-index'); scroll.append(table); main.append(scroll);
  const backups = element('section', 'prose section'); backups.id = 'backups';
  backups.append(element('h2', '', es ? 'Conservación y respaldos' : 'Retention and backups'));
  backups.append(element('p', 'your-data-review', localExpiryNotice[language]));
  for (const [title, body] of es ? [
    ['En la aplicación', 'Usá el control de borrado y revisá la papelera, las versiones y los enlaces compartidos. Cerrar una pestaña no borra el contenido del servidor.'],
    ['En los respaldos', 'Una copia anterior puede recuperar un elemento borrado. Antes de reabrir el servicio hay que revisar las eliminaciones pendientes.'],
    ['En otros equipos', 'Las descargas y exportaciones son independientes. Borrá tus copias y pedí a los destinatarios que revisen las suyas.'],
  ] : [
    ['In the application', 'Use the deletion control and check trash, versions and shared links. Closing a tab leaves server content in place.'],
    ['In recovery copies', 'An older backup can restore a deleted item. The operator must check for later deletions before reopening a restored service.'],
    ['On other devices', 'Downloads and exports are independent. Delete your own copies and ask recipients to check theirs.'],
  ]) backups.append(element('h3','',title),element('p','',body));
  backups.append(element('p', '', es
    ? 'En condiciones normales, conservamos los respaldos locales ordinarios durante 14 días. Para FreshRSS, la política prevé hasta siete copias diarias durante 7 días y cuatro semanales durante 28 días. Una ejecución manual también cuenta.'
    : 'Our normal policy limits ordinary local backups to 14 days. For FreshRSS the limits are up to seven daily copies for 7 days and four weekly copies for 28 days. Manual runs count too.'));
  backups.append(element('p', '', es
    ? 'El plazo habitual se cuenta desde que se borra la última copia activa. El respaldo local puede tener hasta 36 horas al enviarse. Luego cuentan hasta 28 días en el almacenamiento externo y la siguiente limpieza diaria.'
    : 'The usual period starts when the last live copy is removed. A local backup can be up to 36 hours old when sent off site. Allow another 28 days in off-site storage and the next daily cleanup.'));
  backups.append(element('p', '', es
    ? 'Las copias locales tienen acceso restringido al operador y comparten el riesgo de falla de la VM. El conjunto de CryptPad, LiberaForms y Wallabag tiene cifrado adicional de respaldo; otros conjuntos locales son archivos o volcados que pueden contener datos cifrados por la propia aplicación. Una tarea diaria intenta enviar los respaldos nativos completos más recientes a Hetzner Storage Box en Falkenstein, Alemania, fuera de la VM. Restic cifra esas copias antes de enviarlas; Hetzner recibe archivos cifrados y metadatos de conexión. Esto no cifra los datos activos frente al operador ni cubre documentos guardados solo en tu navegador.'
    : 'Local copies have restricted operator access and share the VM’s failure risk. The CryptPad, LiberaForms and Wallabag suite has additional backup encryption; other local sets are archives or dumps that may contain application-encrypted data. A daily job attempts to copy the latest completed native backups to Hetzner Storage Box in Falkenstein, Germany, outside the VM. Restic encrypts those copies before transfer; Hetzner receives encrypted files and connection metadata. This does not encrypt live data against the operator or cover documents kept only in your browser.'));
  backups.append(element('p', '', es
    ? 'La rotación externa selecciona hasta siete copias diarias y cuatro semanales, con un límite de 28 días al ejecutar la limpieza. Si falla una comprobación, conservamos los respaldos afectados para revisarlos. El 22 de diciembre retiramos las siete copias antiguas que estaban en revisión tras verificar copias más recientes. Las excepciones pueden durar más que el plazo habitual. Las copias independientes de la máquina virtual y los registros de proveedores tienen plazos sin verificar.'
    : 'Off-site rotation selects up to seven daily and four weekly copies, capped at 28 days at cleanup. If a check fails, we hold the affected backups for review. On 22 December we removed the seven older copies under review after checking newer replacements. New exceptions can last longer than the usual period. We have no verified expiry for separate VM snapshots or provider logs.'));
  backups.append(element('p', '', es
    ? 'Las comprobaciones del 10 de octubre recuperaron un archivo ficticio desde Storage Box, compararon los hashes de 94 archivos descargados y abrieron la base de identidad recuperada en una instalación aislada. Esto no prueba la recuperación completa de cada aplicación ni del servidor. Grist, Candlr y Bookplate se añadieron después: se probó su restauración local con datos ficticios, pero no una restauración de su copia externa. Conservá tus propias exportaciones y comprobá que podás abrirlas.'
    : 'Checks on 10 October recovered a fictional file from Storage Box, compared hashes for 94 downloaded files and opened the recovered identity database in an isolated installation. This does not test complete recovery of every application or the host. Grist, Candlr and Bookplate were added later: their local restore passed with fictional data, but their off-host copy has not been restored in a test. Keep your own exports and check that you can open them.'));
  backups.append(element('p', '', es
    ? 'Los nuevos respaldos de aplicaciones excluyen el contenido temporal de PrivateBin y las partidas y sesiones de Family Chess; solo conservan su configuración. Tampoco incluyen secretos de Yopass, la caché de mensajes de ntfy, pizarras WBO ni archivos transferidos. Las copias anteriores y las copias independientes de la VM pueden conservar datos previos. Las guías explican por separado las exportaciones, el borrado y las copias compartidas.'
    : 'New application backups exclude temporary PrivateBin content and Family Chess games and sessions; they retain configuration only. They also exclude Yopass secrets, ntfy’s message cache, WBO boards and transferred files. Earlier backups and separate VM copies can retain older data. Each guide explains exports, deletion and shared copies separately.'));
  main.append(backups);
  for (const guide of guides) {
    const copy = guide.copy[language]; const section = element('section', 'prose section'); section.id = guide.id;
    const retired = retiredAccounts.get(guide.id);
    if (retired) {
      section.append(element('h2', '', guide.name + ' · ' + guide.version + (es ? ' · Servicio retirado' : ' · Service retired')),
        element('p', '', retired[language] + (es ? ' Si necesitás ayuda con tus datos, escribí a admin@utilibre.org.' : ' For help with your data, email admin@utilibre.org.')));
      main.append(section);
      continue;
    }
    section.append(element('h2', '', `${guide.name} · ${guide.version}`), element('p', '', copy.stored));
    const current = catalogEntry(guide.id)?.installedVersion;
    if (needsReview(guide.version, current)) {
      section.append(element('p', 'your-data-review', es
        ? 'La versión cambió. Falta volver a probar estos pasos. Antes de borrar datos, comprobá que podás abrir la copia y sus adjuntos.'
        : 'The version changed. These steps still need rechecking. Before deleting data, check that you can open your copy and its attachments.'));
    }
    const steps = element('ol'); for (const step of copy.steps) steps.append(element('li', '', step)); section.append(steps);
    for (const [label, text] of [[es ? 'Qué incluye y qué omite' : 'Included and omitted', copy.scope], [es ? 'Cómo volver a abrirlo' : 'Reopen or import', copy.reopen], [es ? 'Borrado y acceso compartido' : 'Deletion and shared access', copy.deletion], [es ? 'Verificación realizada' : 'Verification performed', copy.checked]]) {
      section.append(element('h3', '', label), element('p', '', text));
    }
    const backupLink = element('a', 'text-link', es ? 'Conservación de respaldos de este servicio' : 'Backup retention for this service'); backupLink.href = '#backups';
    const source = element('a', 'text-link', es ? 'Documentación del proyecto' : 'Upstream documentation'); source.href = guide.source;
    const links = element('div', 'guide-links'); links.append(backupLink, source); section.append(links); main.append(section);
  }
  const temporary = element('section', 'prose section');
  temporary.append(element('h2', '', es ? 'Pastes, notificaciones y pizarras temporales' : 'Pastes, notifications and temporary boards'));
  temporary.append(element('p', '', es ? 'Estos servicios tienen controles y plazos propios. Guardá lo necesario antes de que expire y consultá la guía o las notas del servicio; no todos ofrecen una exportación de cuenta.' : 'These services have their own controls and expiry. Save what you need before it expires and check the guide or service notes; not every service has an account export.'));
  const temporaryLinks = element('div', 'guide-links');
  for (const [label, href] of [
    ['PrivateBin', `/${language}/${es ? 'guias/compartir-codigo' : 'guides/share-code'}`],
    ['Rustpad', practicalGuidePath('shared-code-pad', language)],
    ['WBO', `/${language}/${es ? 'guias/pizarra-compartida' : 'guides/shared-whiteboard'}`],
    ['Yopass', `${routePath('transparency', language)}#privacy-yopass`],
    ['ntfy', `${routePath('transparency', language)}#privacy-ntfy`],
  ] as const) { const link = element('a', 'text-link', label); link.href = href; temporaryLinks.append(link); }
  temporary.append(temporaryLinks); main.append(temporary);
  const closure = element('section', 'prose section'); closure.append(element('h2', '', t('closure.title')), element('p', '', t('closure.body')));
  const status = element('a', 'text-link', es ? 'Consultar el estado' : 'Check service status'); status.href = routePath('status', language); closure.append(status);
  closure.append(element('p', '', es ? 'La página de estado usa esta infraestructura: una caída total también puede impedir que cargue. No dependás de ella como único aviso.' : 'The status page uses this infrastructure: a complete outage can also prevent it from loading. Do not rely on it as your only notice.'));
  main.append(closure); return main;
}
