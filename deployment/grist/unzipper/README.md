# Grist ExcelJS archive dependency

Grist keeps ExcelJS 4.2.1. The application manifest resolves its unzipper
dependency to 0.12.5. The Yarn lock keeps the existing shared dependency
versions and includes the archive reader's exact dependencies.

Check the input image ID and npm archive integrity in `inputs.json`.
Place the authenticated archives, `check.cjs`, and the application
`package.json` and `yarn.lock` from `../js-dependencies/` beside the
Dockerfile. Build with networking disabled. The fixture opens, streams
and extracts a fictional XLSX workbook and reads its two sheets with
ExcelJS's workbook reader.
