# Public privacy tests, workshops and updates

Start from the [Spanish workshops](https://utilibre.org/es/talleres) or
[English workshops](https://utilibre.org/en/workshops). The guide indexes link
to these pages. Each activity fits on a sheet at the default print scale on
A4 or Letter. Without scripts, use the browser's Print command. On a shared
computer, use fictional examples and remove only the copies you created.
Avoid recording names, URLs, histories, screen contents or network traces.

## Repeat a test

The [Spanish](https://utilibre.org/es/pruebas-de-privacidad) and
[English](https://utilibre.org/en/privacy-tests) pages distinguish the result
of a particular isolated run from what a reader can try on the public site.
The [link export record](records/link-cleaner-2026-12-26.md) and
[PDF record](records/browser-workflows-2026-12-22.md) document the builds,
inputs, checks and limits. Retain the old failure when recording a correction.
Check the exported artifact in an independent viewer. Report a different
result privately if it can reveal sensitive data. Use a fresh browser profile
and synthetic examples. Never attach a real visitor's files or raw logs.

For a new experiment, record the date, exact software, task, input, observable
output, contacted destinations and what the test cannot establish. Link the
evidence at a fixed revision. Keep both versions of the exercise in
[learning.ts](../portal/src/pages/learning.ts) and existing section anchors
stable. Check that the samples still work in each language.

## Subscribe or edit

Paste [the Spanish Atom address](https://utilibre.org/es/atom.xml) or
[the English Atom address](https://utilibre.org/en/atom.xml) into a reader.
The first-party feeds contain selected changes and findings. The reader
contacts Utilibre to retrieve updates. There is no signup, subscriber list,
tracking parameter or social network dependency.

Edit [updates.ts](../portal/src/updates.ts) for a substantive update. Add a
stable ID, UTC timestamp, bilingual title and summary, and an existing route.
The initial entries use the dates of the underlying changes. Preserve IDs and
advance the timestamp on significant corrections. Keep the latest update
first. Do not copy query strings, visitor data or unpublished links.

## Check a release

Use the [portal test environment](testing.md). After the build run
`npx --no-install vitest run tests/unit/learning.test.ts tests/unit/fediverse.test.ts tests/unit/seo.test.ts`
and `npx --no-install playwright test tests/e2e/learning.spec.ts` from
`portal/`. Test a clean print preview with the browser's own headers and
footers turned off. Confirm the three task addresses, printable notes,
sample downloads, language switch and keyboard navigation.

For an authorized release check both feed paths anonymously. Expect HTTP 200,
Atom XML, the correct language, a stable self link and no cookies. Allow up
to 15 minutes for a cached response. Check all four pages before JavaScript,
their canonical URLs, language pairs and footer links. Previews and other
origins should have no official feed. If the image fails its checks, restore
the previous pinned portal image only and repeat its health and route checks.
No account, application database, edge or scheduler migration is involved.
