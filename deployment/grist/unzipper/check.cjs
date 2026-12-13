const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const root = process.env.GRIST_FIXTURE_ROOT || '/grist';
const req = (name) => require(require.resolve(name, { paths: [root] }));
const ExcelJS = req('exceljs');
const iterateStream = req('exceljs/lib/utils/iterate-stream');
const unzipper = req('unzipper');
const version = req('unzipper/package.json').version;
assert.equal(version, process.argv[2] || '0.12.5');

async function streamWorkbook(input) {
  const values = [];
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(input, {
    sharedStrings: 'cache',
    styles: 'cache',
    worksheets: 'emit',
  });
  for await (const sheet of reader) {
    for await (const row of sheet) values.push(row.values.slice(1));
  }
  return values;
}

async function main() {
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'grist-workbook-'));
  try {
    const file = path.join(work, 'practice.xlsx');
    const book = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: file,
      useSharedStrings: true,
      useStyles: true,
    });
    const first = book.addWorksheet('Practice');
    first.addRow(['Item', 'Quantity', 'Total']).commit();
    first.addRow(['Cuaderno ñ', 7, { formula: 'B2*3', result: 21 }]).commit();
    first.commit();
    const second = book.addWorksheet('Summary');
    second.addRow(['Café', 21]).commit();
    second.commit();
    await book.commit();

    const document = await fs.readFile(file);
    const parsed = await unzipper.Open.buffer(document);
    const worksheet = 'xl/worksheets/sheet1.xml';
    assert(parsed.files.some((entry) => entry.path === worksheet));
    const rendered = await parsed.files.find((entry) => entry.path === worksheet).buffer();
    assert.match(rendered.toString(), /B2\*3/);
    const paths = [];
    const stream = Readable.from(document).pipe(unzipper.Parse({ forceStream: true }));
    for await (const entry of iterateStream(stream)) {
      paths.push(entry.path);
      await entry.autodrain().promise();
    }
    assert(paths.includes(worksheet));
    const extracted = path.join(work, 'workbook');
    await parsed.extract({ path: extracted });
    assert.deepEqual(await fs.readFile(path.join(extracted, worksheet)), rendered);

    const data = await streamWorkbook(file);
    assert.deepEqual(data.slice(0, 3), [
      ['Item', 'Quantity', 'Total'],
      ['Cuaderno ñ', 7, { formula: 'B2*3', result: 21 }],
      ['Café', 21],
    ]);
    if (process.argv[3]) {
      const actual = await streamWorkbook(process.argv[3]);
      assert.deepEqual(actual[0].map((x) => String(x)), ['Quantity', 'Total']);
      assert.deepEqual(actual[1], [7, 21]);
    }
    console.log(JSON.stringify({ version, normalZipOpen: true, normalZipStream: true,
      normalZipExtract: true, exceljsStreamingWorksheetCount: 2,
      existingAppWorkbookParsed: Boolean(process.argv[3]) }));
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
