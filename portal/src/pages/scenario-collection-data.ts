import type { Language } from '../i18n/index.ts';

type Copy = Record<Language, string>;
export interface ScenarioCollection {
  id: string;
  paths: Copy;
  title: Copy;
  description: Copy;
  tools: Array<{ id: string; purpose: Copy; guide: string }>;
  example: {
    title: Copy;
    result: Copy;
    steps: Record<Language, string[]>;
    sample: string;
    sampleLabel: Copy;
    guide: string;
  };
  privacy: Copy;
  mobile: Copy;
}

// Curated views of existing catalogue IDs, not another application registry.
// Application URLs, access and availability always come from the catalogue.
export const scenarioCollections: readonly ScenarioCollection[] = [
  {
    id: 'documents',
    paths: { en: 'collections/documents-and-applications', es: 'colecciones/documentos-y-tramites' },
    title: { en: 'Documents and applications', es: 'Documentos y trámites' },
    description: {
      en: 'Read a scan, prepare an image for a submission, and move the finished file to the device where you need it.',
      es: 'Leé un escaneo, prepará una imagen para una solicitud y pasá el archivo terminado al dispositivo donde lo necesitás.',
    },
    tools: [
      { id: 'openresume', purpose: { en: 'Prepare a résumé from a Guatemalan practice example before merging your PDFs.', es: 'Prepará un currículum con un ejemplo de Guatemala antes de unir los PDF.' }, guide: 'openresume' },
      { id: 'bentopdf', purpose: { en: 'Work with a PDF or recognize scanned text.', es: 'Trabajá con un PDF o reconocé texto escaneado.' }, guide: 'scan' },
      { id: 'minipaint', purpose: { en: 'Crop an image or change its pixel dimensions.', es: 'Recortá una imagen o cambiá sus dimensiones en píxeles.' }, guide: 'image' },
      { id: 'omni-compress-image', purpose: { en: 'Compress an image, then check its actual file size.', es: 'Comprimí una imagen y revisá cuánto pesa el archivo.' }, guide: 'image' },
      { id: 'pairdrop', purpose: { en: 'Move the checked file between your devices.', es: 'Pasá el archivo revisado entre tus dispositivos.' }, guide: 'transfer' },
    ],
    example: {
      title: { en: 'Practice: prepare an image for an upload', es: 'Práctica: prepará una imagen para subirla' },
      result: {
        en: 'Expected result: a downloaded image measuring 600 × 400 pixels, with readable text. The practice target is under 200 KB; check the actual file. These are fictional requirements, not identity-photo rules.',
        es: 'Resultado esperado: una imagen descargada de 600 × 400 píxeles, con texto legible. La meta de práctica es menos de 200 KB; comprobá el archivo real. Son requisitos ficticios, no normas para fotos de identidad.',
      },
      steps: {
        en: [
          'Download the fictional 1200 × 800 image. In miniPaint, use File → Open → Open File. Keep the original.',
          'Choose Image → Resize. Set width to 600 and leave height and percentage empty to preserve the ratio. Export your copy with File → Export.',
          'If the download is over the practice limit, open it in OmniTools image compression and download the result. This is a manual handoff, not an automatic pipeline.',
          'Reopen the download. Check 600 × 400 pixels, actual size and legibility. For a real submission, use the receiving site’s own requirements.',
        ],
        es: [
          'Descargá la imagen ficticia de 1200 × 800. En miniPaint, usá File → Open → Open File. Conservá el original.',
          'Elegí Image → Resize. Escribí 600 en el ancho y dejá vacíos la altura y el porcentaje para conservar la proporción. Exportá tu copia con File → Export.',
          'Si la descarga supera el límite del ejercicio, abrila en la compresión de imágenes de OmniTools y descargá el resultado. Es un paso manual, no un proceso automático entre aplicaciones.',
          'Reabrí la descarga. Revisá los 600 × 400 píxeles, el peso real y la legibilidad. En una solicitud real, mandan los requisitos del sitio que recibe el archivo.',
        ],
      },
      sample: 'fictional-image.jpg',
      sampleLabel: { en: 'Download the fictional practice image (JPEG)', es: 'Descargar la imagen ficticia de práctica (JPEG)' },
      guide: 'image',
    },
    privacy: {
      en: 'The PDF and image steps process files in the browser. PairDrop has its own transfer and connection limits: read its guide before sending. Downloaded files are not encrypted automatically. Do not leave personal documents or downloads on a shared device.',
      es: 'Los pasos de PDF e imágenes procesan archivos en el navegador. PairDrop tiene sus propios límites de transferencia y conexión: leé su guía antes de enviar. Las descargas no se cifran automáticamente. No dejés documentos personales ni descargas en un dispositivo compartido.',
    },
    mobile: {
      en: 'A larger screen helps with miniPaint’s controls. On a phone, start with the small sample, keep the guide in its own tab and find the result in your browser’s downloads or Files app. OCR may need an initial language-data download. Keep both devices awake during transfer and reopen the received file before closing either tab.',
      es: 'Una pantalla grande facilita los controles de miniPaint. En un teléfono, empezá con el ejemplo pequeño, dejá la guía en su propia pestaña y buscá el resultado en Descargas del navegador o en Archivos. El OCR puede necesitar descargar datos del idioma al principio. Mantené ambos dispositivos despiertos durante la transferencia y reabrí el archivo recibido antes de cerrar las pestañas.',
    },
  },
  {
    id: 'workshop',
    paths: { en: 'collections/organize-a-workshop', es: 'colecciones/organiza-un-taller' },
    title: { en: 'Organize a workshop', es: 'Organizá un taller' },
    description: {
      en: 'Agree on a date, prepare an activity and share its invitation. Start with a small, editable workshop plan.',
      es: 'Elegí una fecha con el grupo, prepará una actividad y compartí la invitación. Empezá con un plan de taller pequeño y editable.',
    },
    tools: [
      { id: 'pollaris', purpose: { en: 'Ask the group which date works, without organizer registration.', es: 'Consultá qué fecha le sirve al grupo, sin registrar al organizador.' }, guide: 'poll' },
      { id: 'gathio', purpose: { en: 'Publish an invitation only after the date is set. Use the public event link in your QR.', es: 'Publicá una invitación cuando se confirme la fecha. Usá el enlace público del evento en el QR.' }, guide: 'gathio' },
      { id: 'excalidraw', purpose: { en: 'Adapt the local workshop board to your activity.', es: 'Adaptá la pizarra local del taller a tu actividad.' }, guide: 'starting-projects' },
      { id: 'drawio', purpose: { en: 'Explain a process with a structured diagram.', es: 'Explicá un proceso con un diagrama estructurado.' }, guide: 'starting-projects' },
      { id: 'qr-offline', purpose: { en: 'Make a QR for the public participant link.', es: 'Creá un QR con el enlace público de participación.' }, guide: 'qr' },
    ],
    example: {
      title: { en: 'Practice: plan a skill-sharing workshop', es: 'Práctica: planificá un taller para compartir habilidades' },
      result: {
        en: 'Expected result: your own editable workshop board with a topic, a practice activity and a closing task. The starting file has Before, During and After notes; it is not a shared writable room.',
        es: 'Resultado esperado: tu propia pizarra editable con un tema, una actividad de práctica y una tarea de cierre. El archivo inicial tiene notas de Antes, Durante y Después; no es una sala compartida.',
      },
      steps: {
        en: [
          'Download the fictional workshop .excalidraw file. Save any existing drawing before opening the example.',
          'In Excalidraw’s main menu, choose Open and select the file. Edit the notes: for example, Before — choose a paper-folding model; During — make one together; After — keep the instructions.',
          'Choose Save to to download your editable copy. Reopen it and check your three notes. The starting-projects guide also includes an editable process diagram.',
          'For a real date, follow the Pollaris guide with two future options and an explicit time zone. Share only its participant link; keep the management link private. You can paste the participant link into QR Tools.',
        ],
        es: [
          'Descargá el archivo ficticio del taller en formato .excalidraw. Guardá cualquier dibujo existente antes de abrir el ejemplo.',
          'En el menú principal de Excalidraw, elegí Abrir y seleccioná el archivo. Editá las notas: por ejemplo, Antes — elegir un modelo de papel; Durante — hacerlo juntos; Después — guardar las instrucciones.',
          'Elegí Guardar en para descargar tu copia editable. Reabrila y comprobá las tres notas. La guía de proyectos de práctica también incluye un diagrama de proceso editable.',
          'Para una fecha real, seguí la guía de Pollaris con dos opciones futuras y una zona horaria explícita. Compartí solo el enlace de participación y guardá el de administración en privado. Podés pegar el enlace de participación en QR Tools.',
        ],
      },
      sample: 'workshop-{lang}.excalidraw',
      sampleLabel: { en: 'Download the editable workshop board (.excalidraw)', es: 'Descargar la pizarra editable del taller (.excalidraw)' },
      guide: 'starting-projects',
    },
    privacy: {
      en: 'The local board, diagram and QR steps do not upload their content. Gathio stores event details on the server. Pollaris sends the poll and votes to Utilibre; do not put confidential details in a public poll. A QR does not make a link private. Saving this toolkit does not save your poll, drawing or management link.',
      es: 'La pizarra local, el diagrama y el QR no suben su contenido en estos pasos. Gathio guarda el evento en el servidor. Pollaris envía la encuesta y los votos a Utilibre; no pongás detalles confidenciales en una encuesta pública. Un QR no vuelve privado un enlace. Guardar esta colección no guarda tu encuesta, dibujo ni enlace de administración.',
    },
    mobile: {
      en: 'Use a larger screen for arranging the board and diagram. When reading a QR on a phone, check its destination before opening it. Keep the editable board as well as any image you share. Real-device file picking, camera access and sharing still depend on the phone and browser.',
      es: 'Usá una pantalla grande para acomodar la pizarra y el diagrama. Al leer un QR en el teléfono, revisá el destino antes de abrirlo. Conservá la pizarra editable además de cualquier imagen que compartás. Elegir archivos, usar la cámara y compartir dependen del teléfono y del navegador.',
    },
  },
  {
    id: 'study',
    paths: { en: 'collections/study-and-presentations', es: 'colecciones/estudio-y-presentaciones' },
    title: { en: 'Study and presentations', es: 'Estudio y presentaciones' },
    description: {
      en: 'Turn notes into a mind map, explain an idea with a diagram or show a small dataset as a chart.',
      es: 'Convertí apuntes en un mapa mental, explicá una idea con un diagrama o presentá pocos datos en una gráfica.',
    },
    tools: [
      { id: 'excalidraw', purpose: { en: 'Sketch the outline before you make the chart.', es: 'Dibujá el esquema antes de hacer la gráfica.' }, guide: 'starting-projects' },
      { id: 'jupyterlite', purpose: { en: 'Start a local notebook. Check the three survey counts by running sum([12, 8, 6]) in a Python cell. You should get 26.', es: 'Abrí un cuaderno local. Comprobá los tres conteos con sum([12, 8, 6]) en una celda de Python. El resultado debe ser 26.' }, guide: 'chart' },
      { id: 'markmap', purpose: { en: 'Make a mind map from a written outline.', es: 'Creá un mapa mental a partir de un esquema escrito.' }, guide: 'mindmap' },
      { id: 'drawio', purpose: { en: 'Arrange the steps or relationships in a diagram.', es: 'Ordená pasos o relaciones en un diagrama.' }, guide: 'starting-projects' },
      { id: 'rawgraphs', purpose: { en: 'Make a chart from a small CSV dataset.', es: 'Creá una gráfica con un pequeño conjunto de datos CSV.' }, guide: 'chart' },
    ],
    example: {
      title: { en: 'Practice: explain a fictional survey', es: 'Práctica: explicá una encuesta ficticia' },
      result: {
        en: 'Expected result: a labelled bar chart of 26 fictional responses. Reading has 12, Practice 8 and Discussion 6. Reading is the most selected activity in this example; these are counts, not percentages or Utilibre usage data.',
        es: 'Resultado esperado: una gráfica de barras rotulada con 26 respuestas ficticias. Lectura tiene 12, Práctica 8 y Debate 6. Lectura es la actividad más elegida en este ejemplo; son cantidades, no porcentajes ni datos de uso de Utilibre.',
      },
      steps: {
        en: [
          'Download the UTF-8 survey CSV. Open RAWGraphs and paste its contents into Load your data. Check the comma separator, the header row and the three numeric values.',
          'Choose Bar chart. Map Activity to Bars and Responses to Size. Keep the activity names visible rather than relying on color.',
          'Use Download to export SVG, then reopen the file. Check all labels and the relative bar lengths: 12 is greater than 8, which is greater than 6.',
          'Add a written explanation when you share the chart: “In this fictional group of 26 responses, 12 chose reading, 8 practice and 6 discussion.” Keep the CSV so you can remake or correct the chart.',
        ],
        es: [
          'Descargá el CSV UTF-8 de la encuesta. Abrí RAWGraphs y pegá su contenido en Load your data. Revisá el separador de comas, los encabezados y los tres valores numéricos.',
          'Elegí Bar chart. Asigná Actividad a Bars y Respuestas a Size. Conservá los nombres de las actividades visibles, sin depender solo del color.',
          'Usá Download para exportar SVG y reabrí el archivo. Revisá todos los rótulos y las barras: 12 es mayor que 8, que es mayor que 6.',
          'Al compartir, agregá una explicación escrita: «En este grupo ficticio de 26 respuestas, 12 eligieron lectura, 8 práctica y 6 debate». Conservá el CSV para volver a crear o corregir la gráfica.',
        ],
      },
      sample: 'survey-{lang}.csv',
      sampleLabel: { en: 'Download the fictional survey (CSV)', es: 'Descargar la encuesta ficticia (CSV)' },
      guide: 'starting-projects',
    },
    privacy: {
      en: 'JupyterLite can contact external servers to load its runtime and packages. These selected tools process the example locally in your browser. Applications still need to be downloaded. Save the outline, native diagram or CSV separately from the exported image: an image is not always an editable backup. Do not treat browser storage as a backup.',
      es: 'JupyterLite puede descargar componentes y paquetes externos. Estas herramientas procesan el ejemplo localmente en el navegador. Las aplicaciones sí deben descargarse. Guardá el esquema, el diagrama nativo o el CSV aparte de la imagen exportada: una imagen no siempre sirve como respaldo editable. No usés el almacenamiento del navegador como respaldo.',
    },
    mobile: {
      en: 'A keyboard and larger screen are recommended for diagrams and RAWGraphs field mapping. A narrow-screen preview alone does not establish that the task is easy on every phone. Start with this three-row dataset, save frequently and open each exported file before sharing.',
      es: 'Se recomiendan teclado y pantalla grande para diagramas y para asignar campos en RAWGraphs. Que la página quepa en una pantalla pequeña no demuestra que la tarea sea fácil en cualquier teléfono. Empezá con estas tres filas, guardá seguido y abrí cada exportación antes de compartirla.',
    },
  },
  {
    id: 'protect',
    paths: { en: 'collections/protect-before-sharing', es: 'colecciones/proteger-antes-de-compartir' },
    title: { en: 'Protect before sharing', es: 'Protegé tus datos antes de compartir' },
    description: { en: 'Check a link, inspect a photo and encrypt the copy you intend to send.', es: 'Revisá un enlace, inspeccioná una foto y cifrá la copia que querés enviar.' },
    tools: [
      { id: 'link-cleaner', purpose: { en: 'Remove tracking parameters from a public link. Keep invitation tokens private.', es: 'Quitá parámetros de seguimiento de un enlace público. Guardá en privado los códigos de invitación.' }, guide: 'link-cleaner' },
      { id: 'image-scrubber', purpose: { en: 'Read the metadata and cover visible identifiers with opaque paint.', es: 'Leé los metadatos y tapá los datos visibles con pintura opaca.' }, guide: 'inspect-photo' },
      { id: 'cyberchef', purpose: { en: 'Compare the SHA-256 of the finished copy with the one the recipient received.', es: 'Compará el SHA-256 de la copia final con el de la copia recibida.' }, guide: 'file-verify' },
      { id: 'hatsh', purpose: { en: 'Encrypt the reviewed copy. Send the password through a separate channel.', es: 'Cifrá la copia revisada. Enviá la contraseña por otro medio.' }, guide: 'local-week' },
    ],
    example: {
      title: { en: 'Prepare a photo for a group', es: 'Prepará una foto para el grupo' },
      result: { en: 'An encrypted file you can decrypt back to the same reviewed PNG.', es: 'Un archivo cifrado que al descifrarlo devuelve el mismo PNG revisado.' },
      steps: {
        en: ['Download the fictional JPEG and inspect the Artist field in Image Scrubber.', 'Paint over the name and code. Save a PNG and inspect it again. Keep the original separate.', 'Use the file verification guide to calculate the PNG’s SHA-256. Encrypt the PNG with a practice password in hat.sh.', 'Decrypt it locally and compare both PNG hashes. Inspect the picture again before sharing.'],
        es: ['Descargá el JPEG ficticio e inspeccioná el campo Artist en Image Scrubber.', 'Tapá el nombre y el código con pintura opaca. Guardá el PNG y revisalo. Conservá el original por separado.', 'Seguí la guía de verificación para calcular el SHA-256 del PNG. Cifrá el PNG con una contraseña de práctica en hat.sh.', 'Descifralo en el navegador y compará los dos valores SHA-256. Revisá la foto otra vez antes de compartirla.'],
      },
      sample: 'fictional-image.jpg', sampleLabel: { en: 'Fictional practice photo (JPEG)', es: 'Foto ficticia de práctica (JPEG)' }, guide: 'file-verify',
    },
    privacy: { en: 'The sample stays in your browser during these steps. Matching hashes show that the copies match. Visible clues can still identify people. No anonymity guarantee.', es: 'El ejemplo se procesa en el navegador. Los valores iguales permiten comparar las copias. Las pistas visibles todavía pueden identificar a las personas. No hay garantía de anonimato.' },
    mobile: { en: 'Check the Downloads folder for unencrypted copies. Use the practice file before working on anything sensitive.', es: 'Revisá si quedaron copias sin cifrar en Descargas. Usá el ejemplo antes de trabajar con algo sensible.' },
  },
  {
    id: 'journalism',
    paths: { en: 'collections/journalism-and-verification', es: 'colecciones/periodismo-y-verificacion' },
    title: { en: 'Journalism and verification', es: 'Periodismo y verificación' },
    description: {
      en: 'Check the original image, protect a source and review a separate copy before publication.',
      es: 'Revisá la imagen original, protegé a tu fuente y comprobá una copia antes de publicarla.',
    },
    tools: [
      { id: 'c2pa', guide: 'c2pa', purpose: { en: 'Check embedded credentials on the original JPEG or PNG. A signature cannot establish that the scene is real. Missing credentials say nothing about AI use.', es: 'Revisá las credenciales del JPEG o PNG original. Una firma no confirma que la escena sea real. Si faltan credenciales, tampoco se sabe si se usó IA.' } },
      { id: 'opentimestamps', guide: 'opentimestamps', purpose: { en: 'Compare the original with its .ots proof. This cannot tell you who created it or the exact time it was captured. An edited copy needs its own proof.', es: 'Compará el original con su prueba .ots. Esto no identifica al autor ni la hora exacta de captura. La copia editada necesita su propia prueba.' } },
      { id: 'autoredact', guide: 'autoredact', purpose: { en: 'Find sensitive text in a working copy. Review every match and look for missed names or addresses.', es: 'Buscá texto sensible en una copia de trabajo. Revisá las coincidencias y buscá nombres o direcciones que hayan pasado inadvertidos.' } },
      { id: 'image-scrubber', guide: 'inspect-photo', purpose: { en: 'Inspect metadata and cover identifying details. Check the exported image again, including reflections and the background.', es: 'Revisá los metadatos y tapá detalles que puedan identificar a alguien. Volvé a revisar la imagen exportada, incluidos los reflejos y el fondo.' } },
    ],
    example: {
      title: { en: 'Before publishing a screenshot', es: 'Antes de publicar una captura' },
      result: { en: 'Keep two files. The original remains intact. In the exported PNG, the email and IP address should both be unreadable.', es: 'Conservá dos archivos. El original queda intacto. En el PNG exportado, el correo y la dirección IP deben quedar ilegibles.' },
      steps: {
        en: ['Download the fictional PNG and open a copy in AutoRedact.', 'Check the detected areas against the original. Look for the email and 203.0.113.42. Cover any omissions before continuing.', 'Download the redacted image and reopen it at full size. Check its filename, metadata and visible details before deciding whether to share it.'],
        es: ['Descargá el PNG ficticio y abrí una copia en AutoRedact.', 'Compará las zonas detectadas con el original. Buscá el correo y 203.0.113.42. Tapá lo que falte antes de seguir.', 'Descargá la imagen editada y volvé a abrirla a tamaño completo. Revisá el nombre del archivo, los metadatos y los detalles visibles antes de decidir si la compartís.'],
      },
      sample: 'autoredact-fictional.png',
      sampleLabel: { en: 'Download the fictional screenshot (PNG)', es: 'Descargar captura ficticia (PNG)' },
      guide: 'autoredact',
    },
    privacy: {
      en: 'These checks run in your browser. Creating or updating a timestamp contacts an external calendar with a commitment or lookup value. Keep originals and proofs separate from public copies. Removing metadata alone cannot protect a source.',
      es: 'Las comprobaciones se hacen en tu navegador. Crear o actualizar una prueba de tiempo envía un compromiso o valor de consulta a un calendario externo. Guardá originales y pruebas aparte de las copias públicas. Borrar metadatos por sí solo no protege a tu fuente.',
    },
    mobile: {
      en: 'Zoom in on each edge. Check which copy your phone selected before sharing. A photo library may sync the original to other devices.',
      es: 'Ampliá cada borde. Antes de compartir, revisá qué copia seleccionó tu teléfono. La galería podría sincronizar el original con otros dispositivos.',
    },
  },
  {
    id: 'gathering',
    paths: { en: 'collections/group-meals-and-expenses', es: 'colecciones/comidas-y-gastos-en-grupo' },
    title: { en: 'Group meals and expenses', es: 'Comidas y gastos en grupo' },
    description: { en: 'Pick a date, scale a recipe and split the bill without creating an account.', es: 'Elegí una fecha, ajustá una receta y repartí los gastos sin crear una cuenta.' },
    tools: [
      { id: 'pollaris', guide: 'poll', purpose: { en: 'Offer a few dates and share only the voting link. Keep the administration link private.', es: 'Proponé varias fechas y compartí solo el enlace para votar. Guardá el de administración en privado.' } },
      { id: 'numbat', guide: 'unit-calculations', purpose: { en: 'Adjust quantities to the number of people coming.', es: 'Ajustá las cantidades según el número de comensales.' } },
      { id: 'spliit', guide: 'shared-expenses', purpose: { en: 'Record who paid, check each share and export a copy. Anyone with the group link can read and edit it.', es: 'Anotá quién pagó, revisá cada parte y exportá una copia. Quien tenga el enlace del grupo puede verlo y editarlo.' } },
    ],
    example: {
      title: { en: 'Four portions become six', es: 'De cuatro a seis porciones' },
      result: { en: 'A recipe for four uses 250 g of flour. For six people you need 375 g.', es: 'Una receta para cuatro lleva 250 g de harina. Para seis personas necesitás 375 g.' },
      steps: {
        en: ['Open the example as text. Use only the first recipe calculation.', 'Enter each recipe line in Numbat, in order. Check that the answer is 375 g.', 'Change six to eight and repeat. The new answer should be 500 g.'],
        es: ['Abrí el ejemplo como texto. Usá solo el primer cálculo, el de la receta.', 'Ingresá las líneas de la receta en Numbat en orden. Comprobá que el resultado sea 375 g.', 'Cambiá seis por ocho y repetí el cálculo. Deberías obtener 500 g.'],
      },
      sample: 'calculations-{lang}.nbt',
      sampleLabel: { en: 'Download practice calculations (.nbt)', es: 'Descargar cálculos de práctica (.nbt)' },
      guide: 'unit-calculations',
    },
    privacy: { en: 'Numbat calculates locally. Pollaris and Spliit store group data on the server. Use nicknames and keep private links out of public invitations.', es: 'Numbat calcula en tu dispositivo. Pollaris y Spliit guardan datos en el servidor. Usá apodos y evitá poner enlaces privados en invitaciones públicas.' },
    mobile: { en: 'Keep the poll and expense links separate. Check the amount and currency before saving each expense.', es: 'Guardá por separado los enlaces de la encuesta y de los gastos. Revisá el monto y la moneda antes de guardar cada gasto.' },
  },
];

export function collectionPath(id: string, language: Language): string {
  const collection = scenarioCollections.find(item => item.id === id);
  if (!collection) throw new Error(`Unknown collection: ${id}`);
  return `/${language}/${collection.paths[language]}`;
}
