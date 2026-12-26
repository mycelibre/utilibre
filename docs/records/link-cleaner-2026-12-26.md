# URL Parameter Cleaner 1.3.2-p2

## What changed

In the previous build a rejected mail link, telephone link or local file URL
could survive in a downloaded report even with redaction on. A browser can
parse those addresses and treat the sensitive part as a path. The default
export now keeps a placeholder and a fixed diagnostic for each rejected row.
It discards every other field on that row. The original input remains available
in the editor and in a deliberately unredacted export.

Review older downloads before sharing. Updating the site cannot change copies
already saved or sent. Even a new redacted report can identify people through
hostnames, paths or query parameter names. Inspect the result. The ordinary
cleaned link preserves unknown values and fragments and is separate from the
redacted report.

At double text size a long parameter name could push the removed-parameter
list outside the viewport. The stylesheet now wraps long names and controls.
The browser test checks a 320 CSS pixel viewport with text enlarged to 200%.
The page requests the revised stylesheet and both modules by version.

## Reproduce the isolated check

The MIT project [URL Parameter Cleaner](https://github.com/loganpendragonmultiverse/url-parameter-cleaner/tree/e3bf8286e1d6dada00099eef2c392df2088e743a)
has no npm dependencies at this revision. Use Node 24, Git, GNU tar and a
fresh private disk-backed work directory. From a committed Utilibre checkout
with the reviewed upstream Git objects available, run the following. Preview
mode writes under the supplied directory without touching the public archive.

```sh
set -eu
work=$(mktemp -d "${TMPDIR:?Set a private disk-backed directory}/cleaner.XXXXXXXX")
archive=$(TMPDIR="$work" node deployment/pack/publish-source.mjs link-cleaner --stage-only)
mkdir "$work/src"
tar -xzf "$archive" -C "$work/src"
sh "$work/src/deployment/link-cleaner/build.sh" "$work/src"
UTILIBRE_LINK_CLEANER_SITE="$work/src/dist/site" \
  UTILIBRE_TEST_REPORT_DIR="$work/browser" node deployment/link-cleaner/check.mjs
```

The browser check uses the portal's Playwright installation and Chromium.
It intercepts requests on a synthetic origin. Run it in an isolated network
namespace. A reader with the downloaded source can extract it into an empty
directory and run `sh deployment/link-cleaner/build.sh "$PWD"` there. The
archive already includes the modified code. To start from the upstream commit
instead, apply these Utilibre patches in order before running the build.

1. `deployment/maintenance/release-refresh-20261106/link-cleaner-1.3.2.patch`
2. `deployment/link-cleaner/redacted-reports.patch`

The publisher checks the patch hashes and the full resulting Git tree against
the committed source replay lock. The build checks the patched files and
versions both module requests so a fresh page requests the fixed code.
Two native regression tests failed on p1. All 27 tests passed on p2.
Chromium downloaded JSON with redaction on, off and back on. The test included
seven rejected lines mixed with a valid URL, checked the entire serialized
report, and preserved the original lines only in the full export. It also
checked clipboard behavior, rule profile round-trip, unrelated browser storage,
mobile width and keyboard activation. No request reached a pasted destination.
This exercise covers the tested workflow. It cannot establish production
delivery, historical sharing or site-wide privacy.

## Release and reversal

Keep the previous static directory, archive, source index and portal image
private and record their hashes. Check the selected commit and CI. Compare
the build from the staged archive with the selected static files. Stop on any
difference. After approval, publish the matching archive and atomically swap
the static directory, then update the source index and bilingual guide.
Check the page, both versioned modules, corresponding source and both guide
languages. Refresh older open tabs before generating new reports.

If delivery fails, isolate the affected route, retain the matching source for
each served build and restore the last verified safe set. Keep the affected
export unavailable if only p1 is available. Preserve warnings about previous
downloads. Never collect pasted URLs or user reports to validate the fix.
