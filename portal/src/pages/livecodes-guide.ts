import type { PracticalGuide } from './practical-guide-data.ts';

export const livecodesGuide: PracticalGuide = {
  id: 'livecodes',
  paths: { en: 'guides/html-editor', es: 'guias/editor-html' },
  tools: [{ id: 'livecodes', label: { en: 'Open HTML editor', es: 'Abrir editor HTML' } }],
  samples: [{
    file: 'livecodes/sample-{lang}.html',
    localized: true,
    label: { en: 'Download a practice HTML file', es: 'Descargar un archivo HTML de práctica' },
  }],
  reviewedOn: '2026-12-02',
  copy: {
    en: {
      title: 'HTML editor with live preview',
      seoDescription: 'Open an HTML file or write HTML, CSS and JavaScript from scratch. Preview your changes and download an HTML file with Utilibre’s free LiveCodes editor.',
      intro: 'Open or paste HTML, see your changes in the preview, and download a copy. Utilibre hosts LiveCodes so you can practice without creating an account.',
      prerequisites: 'Use a modern browser. Start with the small sample below on a phone. An external keyboard or a wider screen helps when working across several tabs.',
      steps: [
        'Open the editor to start with a short sample. To use your own file, choose Open HTML file and select an .html or .htm file up to 2 MB. The editor will ask before replacing changes.',
        'Edit the heading in the HTML tab and check the new text in the preview. Use CSS to adjust its appearance or JS to add a small interaction. A file with inline styles and scripts can also be edited in the HTML tab.',
        'Choose Download HTML. Open index.html from your downloads and confirm the heading, styles and interaction work. Keep the original file if you need its exact formatting or folder structure.',
      ],
      success: 'Your downloaded HTML opens on its own and shows the changes you made in the preview.',
      troubleshooting: 'Use inline CSS and JavaScript for a self-contained example. The isolated preview blocks external assets and form submissions. Relative links can depend on where you save the downloaded file.',
      privacy: 'Import, editing, preview and download run in your browser. Download your work before leaving the tab. When you open the downloaded file outside the editor, links and scripts follow your browser’s normal rules.',
      next: 'Try a second change and compare the two downloads. For editing text together with someone else, use the separate Rustpad workflow.',
    },
    es: {
      title: 'Editor HTML con vista previa',
      seoDescription: 'Abrí un archivo HTML o escribí HTML, CSS y JavaScript desde cero. Previsualizá los cambios y descargá el archivo con LiveCodes en Utilibre.',
      intro: 'Abrí o pegá código HTML, mirá los cambios en la vista previa y descargá una copia. Utilibre aloja LiveCodes para que podás practicar sin crear una cuenta.',
      prerequisites: 'Usá un navegador actualizado. En un teléfono, empezá con el ejemplo pequeño de abajo. Un teclado externo o una pantalla amplia facilita trabajar con varias pestañas.',
      steps: [
        'Abrí el editor para empezar con un ejemplo breve. Para usar tu propio archivo, elegí Abrir archivo HTML y seleccioná un archivo .html o .htm de hasta 2 MB. El editor pide confirmación antes de reemplazar tus cambios.',
        'Editá el título en la pestaña HTML y comprobá el nuevo texto en la vista previa. Usá CSS para cambiar su aspecto o JS para agregar una interacción. Si el archivo incluye estilos y scripts internos, también podés editarlos en la pestaña HTML.',
        'Elegí Descargar HTML. Abrí index.html desde Descargas y comprobá que funcionen el título, los estilos y la interacción. Conservá el original si necesitás mantener su formato exacto o su estructura de carpetas.',
      ],
      success: 'El HTML descargado se abre por sí solo y muestra los cambios que hiciste en la vista previa.',
      troubleshooting: 'Usá CSS y JavaScript internos para un ejemplo independiente. La vista previa aislada bloquea los recursos externos y el envío de formularios. Los enlaces relativos pueden depender de dónde guardés el archivo.',
      privacy: 'La importación, edición, vista previa y descarga funcionan en tu navegador. Descargá tu trabajo antes de salir de la pestaña. Al abrir el archivo descargado fuera del editor, los enlaces y scripts siguen las reglas habituales de tu navegador.',
      next: 'Probá otro cambio y compará las dos descargas. Para editar texto con otra persona, podés usar Rustpad.',
    },
  },
};
