# Current operations

Catalog reconciled 26 December 2026. Runtime notes date to 28 November. Dated evidence remains in the linked records.

See the [25 December recheck](records/recheck-2026-12-25.md) for the
backup rollout gates, release holds, export scope and isolated verification.

## Service and release state

- Keep [LibRedirect destinations](public-instance-submissions.md#libredirect-withdrawal-check)
  available. This permanent rule applies to every service retirement, including
  changes to aliases, gateways, portal links, monitoring, edge routes or DNS.

- Expansion is closed. The catalog currently contains 125 entries for 118 providers, including
  task shortcuts into shared applications. A catalog entry is not a distinct
  container or proof that its full workflow succeeds.
- Withdrawn account entries remain in the historical catalog. The
  [withdrawal procedure](account-withdrawal.md) keeps existing backup
  schedules and documents the required independent monitor changes.
- The November inventory recorded 178 containers. The portal build, TypeScript check,
  127 unit tests, and a focused bilingual browser workflow passed on 26 November.
- The November catalog page was deployed as
  `utilibre-portal:catalog-slim-20261126`; the public English and Spanish
  catalog routes returned HTTP 200 after deployment.
- The [service list](services.md) and runtime configuration determine access.
  The public [status page](https://utilibre.org/en/status) shows current probes;
  probes do not test every application workflow.

## Security and recovery

See the [26 December review](records/recovery-and-staging-2026-12-26.md)
for held generations, release evidence and pending checks. Local expiry
remains suspended. The November numbers below are historical.

- The 28 November rescan leaves **0 critical, 30 high, and 5,716 medium** open
  package and target records after 48 image releases across 102 containers.
  All 30 high records concern the ACL caller migration. [Maintenance record](records/security-2026-11-28.md)
- SSH password authentication was disabled on this VM on 26 November. Root
  recovery remains available through its authorized key. The source drop-in is
  [`deployment/utilibre/ssh/00-utilibre-hardening.conf`](../deployment/utilibre/ssh/00-utilibre-hardening.conf).
- Five gateways now trust only the exact Caddy VM address for forwarded client
  IPs. Their configs were validated, reloaded, and checked locally.
- **The 17 identified HTTP ingress gaps are now filtered.** The
  [edge firewall helper](../deployment/utilibre/scripts/utilibre-edge-firewall)
  is installed and enabled with the five core listeners plus twelve explicitly
  listed HTTP origins. Isolated packet tests verified exact-edge access,
  rejection of another source, idempotence and rollback. Public responses
  stayed unchanged after activation; Search returned HTTP 429 both before and
  after. Existing firewall rules, mail and voice policies were preserved.
  A reboot and a test from a separate unauthorized physical host have not been
  performed. See the [firewall runbook](firewall.md).
- The [26 November critical/high review](records/security-2026-11-26.md) records the
  completed OpenSSL, Zstandard and font releases across 32 images/38 containers,
  host OpenSSL and kernel mitigations. Expanded running-kernel coverage leaves
  0 unresolved critical / 49 high records before reboot: 19 kernel matches fixed
  by the installed update and 30 unresolved ACL caller records. Consult the
  [postboot status](records/security-2026-11-26-postboot.md) for activation and
  the independent verification result. Counts describe artifact occurrences;
  older checkpoints are historical.
- [Backup checks](backups.md) include representative restores. A full VM
  disaster-recovery restore has not been tested on an isolated target.

## Scope decisions

The safest way to reduce the maintenance load is to review overlapping tools
and brittle upstream frontends before retirement. Use patch/release effort,
catalog overlap, access value and export obligations. Utilibre keeps no local
visitor analytics for ranking services. Initial review groups:

| Group | Candidate comparison | Decision needed |
| --- | --- | --- |
| QR | Mini QR and Offline QR | Choose a default by offline behavior, format support and maintenance cost. |
| Diagrams | draw.io, Excalidraw, Markmap, WBO, One File | Keep distinct drawing, mind-map and collaboration jobs clear in the catalog. |
| Images | OmniTools image tasks, miniPaint, SVGEdit, Image Scrubber | Compare task overlap; retain safety-specific behavior such as opaque redaction. |
| Reader frontends | Redlib, Priviblur, BreezeWiki, Rimgo, SafeTwitch and related frontends | Budget for upstream breakage; retire a broken frontend if repair cost exceeds access value. |
| Planning | Vikunja and other retained account services | Compare distinct jobs and export paths before considering retirement. |

No service retirement is approved by this table. Account data needs an export
and notice plan before a persistent service is shut down.
