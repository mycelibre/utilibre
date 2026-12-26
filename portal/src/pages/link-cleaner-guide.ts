import type { PracticalGuide } from './practical-guide-data.ts';

export const linkCleanerGuides: PracticalGuide[] = [{
  id: 'link-cleaner', paths: { en: 'guides/clean-link', es: 'guias/limpiar-enlace' },
  tools: [{ id: 'link-cleaner', label: { en: 'Open URL Parameter Cleaner', es: 'Abrir URL Parameter Cleaner' } }],
  samples: [], reviewedOn: '2026-12-26',
  copy: {
    en: {
      title: 'Remove tracking parameters from a link',
      intro: 'Clean known tracking parameters locally, then review what remains before sharing. The cleaner does not visit the pasted links.',
      prerequisites: 'The controls are in English. A cleaned link can still contain identifiers or lead to an unsafe destination; this tool does not check whether a link is safe.',
      steps: [
        'Paste one URL per line. For a fictional example use https://example.invalid/article?id=42&utm_source=example#section. Do not open this example destination.',
        'Choose Review cleaned URLs. The example should become https://example.invalid/article?id=42#section: the known tracking parameter is removed while the functional id and fragment stay.',
        'Review each result and removed parameter. Unknown parameters, repeated values and fragments are retained by default. Add an explicit custom removal rule only when you understand what the parameter does; keep rules take precedence.',
        'Choose Copy valid results and paste into a place where you can inspect the text. Invalid inputs are excluded from the copied results.',
        'Use Export rule profile to save rules and Import rule profile to reuse them. For a report, choose Export audit JSON. Leave redaction on to hide rejected lines, credentials, query values and fragments. Check domains, paths and parameter names before sharing. Turning redaction off includes the original input, even rejected lines.',
      ],
      success: "The example URL loses utm_source but keeps id=42 and #section. The copied link matches the result shown; inspect any remaining parameters.",
      troubleshooting: 'A parameter remaining in a result is not necessarily a bug: unknown parameters are preserved to avoid breaking links. Review customized rules carefully. Reloading clears the current page input and results.',
      privacy: 'Check older downloads before sharing. In version 1.3.2-p1, even a redacted report could include rejected email addresses, phone numbers or file paths. Downloads stay on your device until you delete them. Cleaning runs in your browser without visiting the addresses you paste or saving a link history. The host receives requests for the tool itself. Other tools on tools.utilibre.org may keep their own browser data.',
      next: 'Check the destination and any remaining identifying path or parameters yourself before sharing. Removing tracking parameters does not expand a shortened link.',
    },
    es: {
      title: 'Quitá parámetros de rastreo de un enlace',
      intro: 'Limpiá parámetros de rastreo conocidos en tu navegador y revisá lo que queda antes de compartir. La herramienta no visita los enlaces que pegás.',
      prerequisites: 'Los controles están en inglés. Un enlace limpio todavía puede contener identificadores o llevar a un destino peligroso; esta herramienta no comprueba si un enlace es seguro.',
      steps: [
        "Pegá una URL por línea. Como ejemplo ficticio usá https://example.invalid/article?id=42&utm_source=example#section. No abrás ese destino de ejemplo.",
        'Elegí Review cleaned URLs. El resultado debería ser https://example.invalid/article?id=42#section: se quita el parámetro de rastreo conocido y se conservan el id funcional y el fragmento.',
        'Revisá cada resultado y los parámetros quitados. Los parámetros desconocidos, los valores repetidos y los fragmentos se conservan. Agregá una regla de eliminación solo si entendés qué hace ese parámetro; las reglas de conservación tienen prioridad.',
        'Elegí Copy valid results y pegá el texto donde podás revisarlo. Las entradas inválidas no se copian.',
        'Usá Export rule profile para guardar reglas e Import rule profile para reutilizarlas. Para descargar un informe, elegí Export audit JSON. Dejá activada la opción para ocultar líneas rechazadas, credenciales, valores de parámetros y fragmentos. Revisá dominios, rutas y nombres de parámetros antes de compartirlo. Si desactivás la opción, el informe incluye el texto original, incluso las líneas rechazadas.',
      ],
      success: "La URL de ejemplo pierde utm_source, pero conserva id=42 y #section. El enlace copiado coincide con el resultado mostrado; revisá los parámetros restantes.",
      troubleshooting: 'Que un parámetro permanezca no implica un fallo: se conservan los desconocidos para evitar romper enlaces. Revisá con cuidado las reglas personalizadas. Al recargar se borran las entradas y los resultados de esta página.',
      privacy: 'Revisá los informes anteriores antes de compartirlos. En la versión 1.3.2-p1, los correos, teléfonos o rutas de archivos que la herramienta rechazaba podían aparecer en el informe aun con la opción de ocultar datos activada. Las descargas quedan en tu dispositivo hasta que las borrés. La limpieza se hace en tu navegador sin visitar los enlaces que pegás ni guardar un historial. El servidor recibe las solicitudes para cargar la herramienta. Otras aplicaciones de tools.utilibre.org pueden guardar sus propios datos en el navegador.',
      next: 'Revisá el destino y los identificadores que queden en la ruta o los parámetros antes de compartir. Quitar parámetros de rastreo no expande un enlace acortado.',
    },
  },
}];
