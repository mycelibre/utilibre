import { mkdir, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';

// Deterministic, synthetic single-page PDFs. No document-processing dependency,
// embedded scripts, links, dates, tracking or real personal information.
const directory = new URL('../public/examples/', import.meta.url);
await mkdir(directory, { recursive: true });
for (const language of ['en', 'es']) for (const letter of ['A', 'B']) {
  const heading = `UTILIBRE ${language === 'es' ? 'EJEMPLO' : 'SAMPLE'} ${letter}`;
  const line = language === 'es' ? 'Documento ficticio. Sin datos personales.' : 'Synthetic document. No personal data.';
  const stream = `BT /F1 24 Tf 60 740 Td (${heading}) Tj 0 -48 Td /F1 14 Tf (${line}) Tj ET\n`;
  const file = letter.toLowerCase();
  await writeFile(new URL(`pdf-${language}-${file}.pdf`, directory), singlePage(stream));

  // Same visible page. Only A draws an address before covering it.
  const es = language === 'es';
  const receipt = [
    '0.97 0.96 0.92 rg 0 0 595 842 re f',
    '0.12 0.27 0.25 rg 48 742 499 48 re f',
    `1 g BT /F1 14 Tf 67 760 Td (UTILIBRE    /    ${es ? 'DOCUMENTO FICTICIO' : 'FICTIONAL DOCUMENT'}) Tj ET`,
    '1 g 48 155 499 587 re f',
    `0.1 g BT /F1 31 Tf 73 670 Td (${es ? 'Recibo' : 'Receipt'}    PATIO-42) Tj ET`,
    '0.63 0.28 0.14 rg 73 637 449 2 re f',
    `0.2 g BT /F1 14 Tf 73 590 Td (${es ? 'Domicilio' : 'Home address'}) Tj ET`,
    ...(letter === 'A' ? ['BT /F1 22 Tf 78 544 Td (Calle Falsa 123) Tj ET'] : []),
    '0 g 73 530 285 40 re f',
    `BT /F1 16 Tf 73 445 Td (${es ? 'Alquiler de sillas' : 'Chair hire'}) Tj ET`,
    'BT /F1 16 Tf 429 445 Td (12 x 3) Tj ET',
    '0.12 0.27 0.25 rg 73 415 449 1 re f',
    'BT /F1 21 Tf 73 372 Td (Total) Tj ET',
    'BT /F1 21 Tf 429 372 Td (36.00) Tj ET',
    `BT /F1 12 Tf 73 207 Td (${es ? 'Sin valor comercial' : 'For practice only'}) Tj ET`,
    '',
  ].join('\n');
  await writeFile(new URL(`pdf-receipt-${language}-${file}.pdf`, directory), singlePage(receipt));
}

function singlePage(stream) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

// Eight numbered A5-sized pages for checking digital booklet order. The words
// are deliberately ASCII so the built-in Helvetica font needs no embedding.
{
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R 10 0 R 12 0 R 14 0 R 16 0 R 18 0 R] /Count 8 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (let page = 1; page <= 8; page++) {
    const pageId = 4 + (page - 1) * 2;
    const stream = `12 12 396 571 re S\nBT /F1 40 Tf 80 430 Td (PAGE_${page}) Tj ET\nBT /F1 18 Tf 180 550 Td (TOP) Tj ET\nBT /F1 14 Tf 20 270 Td (LEFT) Tj ET\nBT /F1 12 Tf 70 40 Td (FICTIONAL / FICTICIO - UTILIBRE) Tj ET\n`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  await writeFile(new URL('booklet-eight-pages.pdf', directory), pdf);
}
