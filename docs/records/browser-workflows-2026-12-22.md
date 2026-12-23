# How we check a PDF workflow without an Internet route

For the separate VERT candidate see the [23 December measurements](safeguards-2026-12-23.md#vert).
This historical record still describes the earlier build.

On 22 December 2026 we tested a small question. Can a person open two
fictional PDFs, put the pages in order and save a new document when the
test machine has no route to the Internet?

## What ran

The [preview inventory](../../deployment/intranet/images.json) pins seven
operator images and their source archives. We started the static servers
individually with networking disabled. Chromium used the same isolated
network namespace as each server. Only loopback was available. A browser
could fetch assets from that local server. It could not reach a public API.

The preview served the usual PDF assets at a fixed loopback address. This
required substituting the production WASM origin. A new copy of the app
still needed this local web server. The test did not simulate an offline
PWA launch or certify the public CDN and its configuration.

1. Open a clean browser context. Watch for requests outside the application
   origin, WebSocket connections and methods other than GET. On the local
   server, count static response bytes using the test instance only.
2. Run `node portal/scripts/build-guide-examples.mjs` from the repository root.
   The [generator](../../portal/scripts/build-guide-examples.mjs) creates fictional
   PDFs in `portal/public/examples/`. Open Merge PDF. Choose `pdf-en-a.pdf`
   and `pdf-en-b.pdf` in order. Download the result. Reopen the output
   before relying on it. Check the order and all four edges of both pages.
3. Repeat with split pages 2–3 from the eight-page practice booklet, PDF
   compression and the English and Spanish scanned notices. For OCR check
   the number 24 against the source. Never use a real application, ID or
   personal document for a regression check.

The merge run produced two pages. It showed no off-origin request or
non-GET application request. The split output had two pages and the
compressed sample had one. English and Spanish OCR found the test quantity.
This is evidence for these workflows under the tested conditions. It cannot
establish what every possible file, future build or external script might do.
A [previous public-browser exercise](../seo-growth.md#functional-and-privacy-evidence)
covers other application versions and tasks.

## What first use costs

Approximate decimal MB in isolated Chromium. For the static PDF operations
the numbers cover the example workflow. Other measurements cover opening
the app or the example action. Server body totals exclude network overhead.
The PairDrop value comes from browser response bodies on an isolated local
instance. No public traffic or visitor analytics went into this table.

| Workflow | MB | Scope |
| --- | ---: | --- |
| Merge PDF | 7.5 | Sample merge and save |
| Split PDF | 4.6 | Extract two pages |
| Compress PDF | 9.0 | One-page scan |
| OCR PDF | 14.0 EN / 13.3 ES | Separate first language runs |
| QR Tools | 1.1 | Initial load including preparation requests |
| VERT | 159.3 | Initial load, before selecting a file |
| PairDrop | 1.9 | App load only, with no transfer |
| OmniTools | 2.0 | Image compression exercise |
| Image Scrubber | 0.2 | Initial load |
| Excalidraw | 5.2 | Initial load |

VERT served 159,287,376 bytes on each of two new launches, including
two requests of 52,892,061 bytes each for the same Pandoc module and one
32,232,419-byte FFmpeg module. Recheck module preloading upstream and
compare with a warm browser before recommending this on mobile data.
These measurements do not establish device memory needs or actual mobile
billing. Cache state, compression and additional operations affect downloads.

## A pilot a library can repeat

Use [the English kit](https://utilibre.org/en/collections/documents-and-applications)
or [the Spanish kit](https://utilibre.org/es/colecciones/documentos-y-tramites).
Allow five minutes for introductions, seven for the processing labels,
thirteen for merge, fifteen for OCR, twelve for review and optional transfer,
and eight to clean up and discuss. Keep the text-file transfer optional.
PairDrop sends the file to another device and can use a relay.

For a first library pilot, check whether readers can find and reopen the
merged PDF on a shared computer. For the second, try the same exercise in
a school or community lab on older devices. Record only group totals with
permission, such as completed independently, needed help or could not
finish. Never collect participant names, files, browser histories or device
identifiers. Fix the confusing step before repeating the session. These are
proposed pilots. No participating institution or endorsement is claimed.
