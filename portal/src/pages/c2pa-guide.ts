import type { PracticalGuide } from './practical-guide-data.ts';

export const c2paGuide: PracticalGuide = {
  id: 'c2pa',
  paths: { en: 'guides/content-credentials', es: 'guias/credenciales-de-contenido' },
  tools: [{ id: 'c2pa', label: { en: 'Inspect an image', es: 'Revisar una imagen' } }],
  samples: [],
  references: [{
    url: 'https://github.com/contentauth/verify-site/blob/a09c33de417c4ed8f6ab4c621f0f802168dc910f/e2e/fixtures/CAICAI.jpg',
    label: { en: 'Example image on GitHub (CAICAI.jpg)', es: 'Imagen de ejemplo en GitHub (CAICAI.jpg)' },
  }],
  reviewedOn: '2026-12-16',
  copy: {
    en: {
      title: 'Check an image for Content Credentials (C2PA)',
      seoDescription: 'Read the signed history of a JPEG or PNG in your browser. Learn what the signature tells you and why a screenshot may have no credentials.',
      intro: 'A photo and a screenshot of that photo can look identical. Content Credentials can tell you which changes a signer recorded in the original file.',
      prerequisites: 'Use the original JPEG or PNG if you have it. To practice, follow the example link below and download CAICAI.jpg from GitHub.',
      steps: [
        'Open the inspector and select the image on your device.',
        'Look for embedded credentials. If present, read who signed them and which edits they describe.',
        'Read the trust status. CAICAI.jpg uses a test certificate. You can see its history even though the inspector marks the signer as unrecognized.',
        'Take a screenshot of the picture, save it as a PNG and inspect that copy. Compare which parts of the history are still there.',
      ],
      success: 'You can tell which claims the file carries and whether the inspector could verify them. Even a valid signature cannot prove that the scene happened as shown.',
      troubleshooting: 'If no credentials appear, try the original. Messaging services can strip them. An unsigned file alone cannot tell you whether AI was used.',
      privacy: 'The image stays in the browser. The inspector uses bundled trust lists without fetching remote credentials or checking revocations online. Opening the optional example visits GitHub.',
      next: 'Keep the original file. Check the source and context of the image before sharing it.',
    },
    es: {
      title: 'Revisar credenciales de contenido de una imagen (C2PA)',
      seoDescription: 'Consultá el historial firmado de un JPEG o PNG en tu navegador. Aprendé qué indica la firma y por qué una captura puede no tener credenciales.',
      intro: 'Una foto y una captura de esa foto pueden verse iguales. Las credenciales de contenido permiten saber qué cambios registró quien firmó el archivo original.',
      prerequisites: 'Si tenés el JPEG o PNG original, usalo. Para practicar, abrí el enlace de ejemplo de abajo y descargá CAICAI.jpg desde GitHub.',
      steps: [
        'Abrí el visor y elegí la imagen en tu dispositivo.',
        'Buscá las credenciales incluidas en la imagen. Si aparecen, leé quién las firmó y qué cambios describen.',
        'Revisá el estado de confianza. CAICAI.jpg usa un certificado de prueba. Podés ver el historial aunque el visor indique que no reconoce al firmante.',
        'Hacé una captura de la foto, guardala como PNG y revisá esa copia. Compará qué partes del historial se conservan.',
      ],
      success: 'Podés identificar qué datos trae la imagen y cuáles pudo verificar el visor. Una firma válida no demuestra que la escena haya ocurrido tal como se ve.',
      troubleshooting: 'Si faltan credenciales, probá con el original. Algunas aplicaciones de mensajería las eliminan. La ausencia de una firma no indica si se usó IA.',
      privacy: 'La imagen se queda en el navegador. El visor usa listas de confianza locales. No busca credenciales externas ni consulta en línea si se revocaron certificados. El enlace de ejemplo abre GitHub.',
      next: 'Conservá la imagen original. Antes de compartirla, comprobá de dónde viene y en qué contexto se publicó.',
    },
  },
};
