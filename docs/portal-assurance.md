# Portal security requirements and evidence

This assessment covers the Utilibre portal and its integration code. It does
not certify the deployments of individual upstream applications. The
[architecture](architecture.md) describes the deployment boundaries.
[Security reporting](../SECURITY.md) explains how to report a problem.

## What users should expect

The portal provides a public catalog, account instructions and status
information. A visitor can browse without an account. Collections belong to
the current browser profile. Following a link to a hosted application crosses
a service boundary and the destination's data handling rules apply. Review
the [inventory](https://utilibre.org/en/transparency) before opening a tool.

The portal cannot guarantee anonymity, availability of upstream providers,
the accuracy of a submitted file or the security of a compromised browser,
extension or operator machine. Anyone with access to the browser profile
may be able to read its saved selections. A shared collection name and its
tool identifiers are readable by anyone who receives the link.

## How these requirements are checked

| Risk and boundary | Design decision | Evidence and limits |
| --- | --- | --- |
| A pasted URL could disclose browsing choices to a third party. | The router builds a destination locally. It offers an explicit link for supported destinations and clears stale results on edits. | [Routing and interaction tests](../portal/tests/unit/portal-interactions.test.ts) exercise configured, unavailable and unsupported destinations. A user who follows a link contacts the destination. |
| A shared selection or import could overwrite local work or open a retired tool. | Limit inputs, validate the schema, preview shared collections and require a decision before replacement. Treat unknown identifiers as inert. | [Collection tests](../portal/tests/unit/toolkits.test.ts) and [browser checks](../portal/tests/e2e/toolkits.spec.ts) cover these paths. Reset is limited to toolkit preferences. |
| A status display could imply success when an observation is missing. | The portal reads predefined service states. Its UI distinguishes a failed poll from service failure and missing observations. Public history is served separately. | [Status tests](../portal/tests/unit/portal-interactions.test.ts) include invalid observations and a failed poll. A reachable endpoint cannot establish that every feature works. |
| A file verification workflow could send private data off device or imply a stronger conclusion than warranted. | Hash locally. OpenTimestamps verification uses a local header. Only an explicit creation or upgrade contacts the specified calendars. The image inspector reads embedded credentials with bundled trust data. | [Proof fixtures](../portal/tests/unit/ots-integration.test.js), [browser checks](../portal/tests/e2e/opentimestamps.spec.ts) and [C2PA review](records/c2pa-2026-12-16.md) record the limits. A supplied header requires independent confirmation. A signature does not establish factual truth. |
| A dependency update could silently alter the public client. | Record upstream versions, require license and source evidence, lock dependencies, and check the packaged files before an operator activates the selected portal image. | [Catalog policy tests](../portal/tests/unit/foss-policy.test.ts) and the [pinned OTS build](../portal/scripts/build-ots.mjs) cover selected checks. Matching local hashes do not authenticate the publisher. |

The browser, HTTPS providers, edge, application VM and external monitor are
separate trust boundaries. A failure of the physical host can affect both
the edge and application VM. Some providers process request metadata and
retention is not fully verified. Preserve service-specific restrictions
when changing routes. Revisit this assessment after changes to data flows,
client dependencies, permissions, storage or delivery.

The [test guide](testing.md) identifies measurement scope. An upstream
dependency review, independent human review, signing and recovery exercises
require their own evidence. No badge or independent audit is implied.
