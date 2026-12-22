// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Language } from '../i18n/index.ts';

const both = (en: string, es: string) => ({ en, es });
export const tasks = [
  { id: 'merge', paths: both('merge-pdf', 'unir-pdf'), tool: 'bentopdf', guide: 'pdf',
    title: both('Merge PDF files locally, without an account', 'Unir PDF en tu navegador, sin crear una cuenta'),
    description: both('Combine several PDFs without uploading them. Try two sample pages and check their order in the finished document.', 'Uní varios PDF sin subirlos. Practicá con dos páginas y revisá el orden en el documento final.') },
  { id: 'ocr', paths: both('ocr-pdf', 'ocr-pdf'), tool: 'bentopdf', guide: 'scan',
    title: both('Run OCR on a scanned PDF in your browser', 'Aplicar OCR a un PDF escaneado en tu navegador'),
    description: both('Make a scan searchable with local English or Spanish OCR. Check names and numbers against a sample notice.', 'Convertí un escaneo en un PDF con texto seleccionable. Probá el OCR local en español o inglés con un aviso ficticio.') },
  { id: 'qr', paths: both('create-qr-code', 'crear-codigo-qr'), tool: 'qr-offline', guide: 'qr',
    title: both('Create a static QR code with an offline, open-source tool', 'Crear un código QR estático con software libre sin conexión'),
    description: both('Encode text or a link directly. Prepare the generator online once, then test a QR code before you print it.', 'Guardá texto o un enlace directamente en el código. Prepará el generador con conexión y probá el QR antes de imprimirlo.') },
  { id: 'convert', paths: both('convert-files', 'convertir-archivos'), tool: 'vert', guide: 'image',
    title: both('Convert files privately in your browser', 'Convertir archivos en tu navegador sin subirlos'),
    description: both('Try a JPEG to PNG conversion with VERT. Find out which formats your device can handle before converting a batch.', 'Pasá una imagen de JPEG a PNG con VERT. Comprobá los formatos disponibles en tu dispositivo antes de convertir varios archivos.') },
  { id: 'send', paths: both('send-files', 'enviar-archivos'), tool: 'pairdrop', guide: 'transfer',
    title: both('Send files between devices without an account', 'Enviar archivos entre dispositivos sin cuenta'),
    description: both('Pair a phone and a computer, confirm the receiver and check a small file before sending a larger one.', 'Vinculá un teléfono y una computadora, confirmá el destinatario y probá con un archivo pequeño antes de enviar uno grande.') },
  { id: 'compress', paths: both('compress-pdf', 'comprimir-pdf'), tool: 'bentopdf', guide: 'pdf',
    title: both('Compress a PDF without uploading it', 'Comprimir un PDF sin subirlo'),
    description: both('Reduce the size of a scanned document for an application. Compare the download with the original before you submit it.', 'Reducí el tamaño de un PDF para una solicitud. Compará el resultado con el original antes de enviarlo.') },
  { id: 'split', paths: both('split-pdf', 'dividir-pdf'), tool: 'bentopdf', guide: 'pdf',
    title: both('Extract pages from a PDF in your browser', 'Extraer páginas de un PDF en tu navegador'),
    description: both('Save a page range as a separate PDF. Check that the download contains only the pages you meant to share.', 'Guardá un rango de páginas en otro PDF. Revisá que la descarga incluya solo las páginas que querías compartir.') },
  { id: 'image', paths: both('compress-image', 'comprimir-imagen'), tool: 'omni-compress-image', guide: 'image',
    title: both('Compress an image locally for an online form', 'Comprimir una imagen para un formulario sin subirla'),
    description: both('Make a JPEG smaller for a form. Check the actual file size, pixel dimensions and fine print before submitting.', 'Reducí el peso de una imagen JPEG y comprobá el tamaño en píxeles y la letra pequeña antes de adjuntarla.') },
  { id: 'photo', paths: both('remove-photo-metadata', 'quitar-metadatos-foto'), tool: 'image-scrubber', guide: 'photo',
    title: both('Remove photo metadata and cover visible details', 'Quitar metadatos de una foto y tapar datos visibles'),
    description: both('Practice on a fictional photo with an EXIF tag and a visible code. Inspect the new PNG before sharing it.', 'Practicá con una foto ficticia que tiene datos EXIF y un código visible. Revisá el PNG antes de compartirlo.') },
  { id: 'board', paths: both('draw-whiteboard', 'dibujar-en-pizarra'), tool: 'excalidraw', guide: 'starting-projects',
    title: both('Draw a workshop plan on a local whiteboard', 'Dibujar el plan de un taller en una pizarra local'),
    description: both('Adapt a sample board in Excalidraw, keep an editable copy and export a picture for participants.', 'Adaptá una pizarra de ejemplo en Excalidraw, guardá una copia editable y exportá una imagen para el grupo.') },
] as const;
export type Task = typeof tasks[number];
export function taskPath(task: Task, lang: Language) { return '/' + lang + '/' + task.paths[lang]; }
