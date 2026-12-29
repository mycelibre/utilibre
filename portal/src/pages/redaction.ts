// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export const redaction = {
  es: {
    title: '¿En cuál de los dos recibos sigue la dirección?',
    intro: 'En la redacción quieren publicar un recibo sin revelar dónde vive la persona que lo pagó. Tenés dos copias ficticias. En ambas se ve la misma franja negra.',
    start: 'Descargá los dos PDF y abrilos en un lector local. Sin subirlos a ningún sitio, averiguá qué quedó en cada uno.',
    files: ['Recibo A (PDF)', 'Recibo B (PDF)'],
    check: 'Buscá PATIO-42 en cada archivo. Está a la vista. Ahora buscá Calle Falsa 123. Probá también copiar toda la página y pegarla en un editor de texto.',
    reveal: 'Compará tu resultado',
    answer: 'En A, el texto de la dirección quedó debajo del rectángulo. B se hizo sin esa línea. Los dos contienen PATIO-42. Si el lector no encuentra ni el código, la búsqueda por sí sola no resuelve la duda.',
    heading: 'Ahora te toca preparar la copia',
    steps: [
      'En LibreOffice Writer escribí PATIO-42, Calle Falsa 123 y PATIO-43 en tres renglones. Dejá una línea en blanco entre cada uno.',
      'Elegí Herramientas ▸ Censurar. En la copia que se abre en Draw, usá el rectángulo de la barra Censura. Cubrí toda la dirección con un poco de margen.',
      'Elegí «Exportar PDF para validación» y guardá una prueba. Después usá «Exportar PDF censurado (en negro)» con otro nombre. El original y la copia de revisión conservan la dirección.',
      'Abrí los dos PDF nuevos. Ampliá los bordes de la franja. ¿Se asoma alguna letra? Buscá la dirección y los dos códigos. Si podés leer o recuperar la dirección, descartá esa copia.',
    ],
    observed: 'En LibreOffice 26.8.3.1 para Linux, el PDF negro quedó como imagen. Los códigos se leían, pero al extraer el texto con Poppler no apareció ni una letra.',
    close: 'Si el resto del recibo identifica a la persona, ¿qué publicarías? Antes de compartir algo real, revisá también el contexto, el nombre del archivo y los metadatos.',
    note: 'Intercambien los papeles y repitan la prueba con un documento en blanco.',
    help: 'Ayuda de LibreOffice sobre censura',
    url: 'https://help.libreoffice.org/latest/es/text/shared/guide/redaction.html',
  },
  en: {
    title: 'Which receipt still has the address?',
    intro: 'An editor needs a copy of a receipt for a story. The person who paid would like to keep their home address private. Both of these fictional copies have a black bar in exactly the same place.',
    start: 'Download both PDFs. Use a reader on your device so you can do the whole exercise offline.',
    files: ['Receipt A (PDF)', 'Receipt B (PDF)'],
    check: 'Start with something you can see. Can you find PATIO-42 in each file using search? Try Calle Falsa 123 next. Copy the whole page into a plain text editor and see what comes along.',
    reveal: 'See what’s in the files',
    answer: 'A still has the address under the rectangle. We left that line out when we made B. Both files contain PATIO-42. If your reader can’t find that either, an empty search result tells you very little.',
    heading: 'Make a copy for the editor',
    steps: [
      'Open a blank document in LibreOffice Writer. Type PATIO-42, Calle Falsa 123 and PATIO-43 on separate lines, with a blank line between each.',
      'Choose Tools ▸ Redact. A copy opens in Draw. Use the rectangle on the Redaction toolbar to cover the address. Leave a little room around the edges.',
      'Save a trial copy with “Export Preview PDF”. Then choose “Export Redacted PDF (Black)” and give it a different name. The original and the preview still have the address.',
      'Reopen both exports. Zoom in along the edges. Any stray letters? Search for the address and both codes. Set the copy aside if you can still read or recover the address.',
    ],
    observed: 'On Linux with LibreOffice 26.8.3.1 the black export turned the whole page into an image. You could still read both codes. Poppler’s text extractor came back empty.',
    close: 'What else on that receipt could give the person away? For a real story, check the surrounding details, the filename and the document metadata too.',
    note: 'Swap roles and try it again with a fresh document.',
    help: 'LibreOffice guide to redaction',
    url: 'https://help.libreoffice.org/latest/en-US/text/shared/guide/redaction.html',
  },
} as const;
