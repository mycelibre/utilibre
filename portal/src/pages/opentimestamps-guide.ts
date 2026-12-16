import type { PracticalGuide } from './practical-guide-data.ts';

export const openTimestampsGuide: PracticalGuide = {
  id: 'opentimestamps',
  paths: { en: 'guides/verify-timestamp', es: 'guias/verificar-sello' },
  tools: [{ id: 'opentimestamps', label: { en: 'Open the verifier', es: 'Abrir el verificador' } }],
  samples: [
    { file: 'ots/hello.txt', label: { en: 'Original file (hello.txt)', es: 'Archivo original (hello.txt)' } },
    { file: 'ots/hello.txt.ots', label: { en: 'Timestamp proof (hello.txt.ots)', es: 'Prueba del sello (hello.txt.ots)' } },
  ],
  sampleNote: {
    en: 'Download both files. Saving the text again in a text editor can change its line endings.',
    es: 'Descargá ambos archivos. Si volvés a guardar el texto en un editor, pueden cambiar los saltos de línea.',
  },
  references: [{ url: 'https://opentimestamps.org/', label: { en: 'How OpenTimestamps works', es: 'Cómo funciona OpenTimestamps (en inglés)' } }],
  reviewedOn: '2026-12-16',
  copy: {
    en: {
      title: 'Verify an OpenTimestamps proof (.ots)',
      seoDescription: 'Check a file against an OpenTimestamps proof without uploading it. Try a sample, change one letter and see what the result tells you.',
      intro: 'Did someone send you the same document twice, or did a word change? Use the original .ots proof to compare each copy on your device.',
      prerequisites: 'Keep the original file and its separate .ots proof. The proof cannot restore a lost document. For a first check, use the two practice files below.',
      steps: [
        'Open the verifier and select the proof hello.txt.ots first. When asked for the original file, choose hello.txt.',
        'The sample should match the included Bitcoin header for block 358391. Change one letter in a copy of hello.txt and check the copy against the same proof. It should fail to match.',
        'For a different block, supply its header from an independent Bitcoin node you trust (80 bytes or 160 hexadecimal characters). Confirm the block height there. A file match alone cannot establish the date.',
        'If the proof covers a batch, select the accompanying utilibre-merkle-v1 JSON manifest. It connects your file to the batch fingerprint recorded in the proof.',
        'To timestamp your own file, start with the document, choose Create timestamp and save the .ots download. If it is pending, try Update proof later. Save the updated proof and check it again with the original file.',
      ],
      success: 'The original matches and the edited copy does not. A confirmed timestamp supports the existence of those bytes by the time of the block. It cannot identify the author, certify the source or give an exact creation time.',
      troubleshooting: 'If the original fails, download it again without printing, exporting or editing it. If a calendar is unavailable, keep the pending proof and try again later.',
      privacy: 'Local checks keep the file on this device. Creating or updating a proof contacts public calendars online. They see a randomized commitment or a lookup value, your IP address and the time. Keep your proof private if others should not be able to check copies of your file.',
      next: 'Keep a backup of the original and the proof together. If you also used a manifest, keep it with them.',
    },
    es: {
      title: 'Cómo verificar un sello de tiempo de OpenTimestamps (.ots)',
      seoDescription: 'Comprobá si un archivo coincide con su prueba .ots sin subirlo. Probá con un ejemplo, cambiá una letra y aprendé a interpretar el resultado.',
      intro: '¿Te enviaron dos veces el mismo documento o cambió alguna palabra? Usá la prueba .ots original para revisar cada copia en tu dispositivo.',
      prerequisites: 'Conservá el archivo original y su prueba .ots por separado. La prueba no permite recuperar un documento perdido. Para empezar, usá los dos archivos de práctica.',
      steps: [
        'Abrí el verificador y elegí primero la prueba hello.txt.ots. Cuando te pida el archivo original, seleccioná hello.txt.',
        'El ejemplo debería coincidir con el encabezado incluido del bloque 358391 de Bitcoin. Cambiá una letra en una copia de hello.txt y revisala con la misma prueba. Ya no debería coincidir.',
        'Para otro bloque, usá su encabezado de un nodo independiente de Bitcoin en el que confiés (80 bytes o 160 caracteres hexadecimales). Confirmá ahí el número de bloque. La coincidencia del archivo por sí sola no comprueba la fecha.',
        'Si la prueba abarca un lote, seleccioná también el manifiesto JSON utilibre-merkle-v1 que la acompaña. Ese archivo conecta tu documento con la huella del lote registrada en la prueba.',
        'Para crear un sello, seleccioná primero tu documento, elegí Crear sello y guardá la descarga .ots. Si está pendiente, probá Actualizar prueba más tarde. Guardá la prueba actualizada y volvé a verificarla con el original.',
      ],
      success: 'El original coincide y la copia editada no. Un sello confirmado respalda que ese contenido ya existía al registrarse el bloque. No identifica al autor, no certifica el origen ni indica la hora exacta de creación.',
      troubleshooting: 'Si el original no coincide, volvé a descargarlo sin imprimirlo, exportarlo ni editarlo. Si un calendario no responde, conservá la prueba pendiente y probá de nuevo más tarde.',
      privacy: 'La verificación local mantiene el archivo en tu dispositivo. Crear o actualizar una prueba requiere conectarse a calendarios públicos. Reciben una huella con datos aleatorios o un código de consulta, tu dirección IP y la hora. Si no querés que otras personas puedan comparar copias del archivo, mantené la prueba en privado.',
      next: 'Guardá una copia de respaldo del original junto con la prueba. Si usaste un manifiesto, incluilo también.',
    },
  },
};
