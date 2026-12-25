# Utilibre Select · editorial review, draft 2

Review a specific task at a specific URL on a specific date. Distinguish the
hosted site, the upstream project and any other installations. An excellent
editor can have a poor sharing service. Include everything a visitor encounters
on the way to the result, including the landing page and the download.

The collection has no target size, category quotas or guaranteed placements.
“Top 0.1%” describes our ambition. A shortlist, however carefully tested,
cannot establish a population percentile. Keep individual scores internal. Publish the
reason to choose the site, a real limitation and the evidence.

## Admission

Use one standard for external sites and Utilibre’s own tools. Each check earns
ten points only when supported by evidence. Any failure rules out admission.
Any missing evidence puts the decision on hold. Require all ten passes
(100/100), then make a separate editorial decision. There is no second tier.
A perfect checklist does not establish a percentile or guarantee safety.

| Check | What a pass requires |
| --- | --- |
| 01 · Free | Complete the whole job including export without a fee, trial, watermark, hidden quota, artificial paywall or paid dependency. |
| 02 · No ads | No advertising, disguised promotions, affiliate manipulation or misleading controls anywhere on the path. |
| 03 · No analytics | No visitor measurement, including cookieless, first-party or opt-out analytics. Check deployed scripts, providers, operator disclosures and available server configuration. |
| 04 · No tracking | No behavioral tracking, fingerprinting or cross-session recognition for profiling. Check identifiers, storage and third-party reuse. |
| 05 · No account | A new visitor can finish without registration, an invitation, a third-party login or surrendering an email address. |
| 06 · Auditable source | Verify a free software license, accessible source for the functioning tool, build instructions and a credible link between deployed behavior and code. Check local changes and required services. |
| 07 · Necessary connections only | Explain the necessity of every connection and payload, including delivery and proportionate security. Identify less invasive alternatives. A convenience such as an external font does not pass. |
| 08 · Exceptional results | Meet a predetermined correctness benchmark, including edge cases. Verify outputs independently of the tool and demonstrate an advantage over strong alternatives. |
| 09 · Usability and accessibility | Complete the task with keyboard and assistive technology, on a small screen and under zoom. Check contrast, focus, errors, translation and recovery. No critical barrier or misleading result. |
| 10 · Transparency and upkeep | Reconcile data flows, logs, retention and deletion with clear public disclosures. Check maintainer identity, working contact or issue tracker, maintenance history and repeated success. |

An author may link to their own services in a clearly identified,
optional note, as in OmniTools. Check where the link leads and what loads
before anyone chooses it. Paid placement, affiliate incentives, a hidden
redirect, tracking or interference with the task still fail the relevant
checks. Apply this distinction equally to every author.

Review technical metadata too. For example, an IP address needed to deliver
a response and a local preference are different from a persistent identifier
used to study visits. Check purpose, reuse, lifetime and recipients. Treat
security cookies as claims to investigate. Using a CDN does not settle
this question. Do not promise zero logs or infer server practices
from a clean browser trace. Explain unknown retention and hold if it changes
the decision. A genuine, minimized network dependency can qualify when it passes all ten checks.

## Run the review

1. **Define the job.** Write a pass condition a reader could check, the
   audience, a privacy risk, a modest device target and a failure case.
   Choose two strong alternatives where available, including a built-in or
   offline option. Record how they were found. Keep the fixture and expected
   output constant. A printable map, for example, must open at the promised
   dimensions with the route in the right place.
2. **Read the primary sources.** Record direct URLs, dates and relevant
   passages for privacy, retention, terms, pricing, operators and dependencies.
   Inspect license, release, maintenance, network calls, default telemetry,
   optional integrations and deployment differences in source. Record the
   exact commit if known. Flag any unverified relationship to the live build and hold if it cannot be resolved.
3. **Try the entire task.** Use synthetic inputs with a unique harmless
   marker, a clean profile without blockers and a returning session. Exercise
   load, refusal of optional choices, input, processing, export, independent
   reopening, errors and deletion. Check offline cold start separately from
   cached reuse. Test optional features separately. Respect access limits.
   Never upload personal records, enter private URLs or trigger third-party
   scans without permission.
4. **Account for data.** Compare an idle baseline to each step and to closing
   the page. Inspect redirects, host ownership, request initiators, query
   strings, headers, bodies, beacons, WebSockets, workers, caches, cookies,
   local and session storage and IndexedDB. Check for the marker, filenames,
   coordinates, derived data and persistent IDs. Repeat without connectivity
   or with the suspected dependency blocked locally to check necessity.
   Absence of a plaintext marker alone proves little. Separate observation,
   source inspection, operator statements and unknowns in the record.
5. **Compare and repeat.** Measure time to a usable result, steps, initial
   transfer and output quality. Test keyboard operation, focus, labels,
   zoom, narrow screens and language barriers. Repeat on another day and
   browser engine, with a real modest phone before making device claims.
   Record failures as well as successes. State when an alternative wins.
6. **Challenge the verdict.** Reproduce the most consequential finding from
   the saved instructions. Look for an explanation that would reverse the
   verdict. Verify both language versions against the same evidence. Record
   editorial approval and any disagreements. Never invent a personal trial,
   reviewer, independent audit or certainty about inaccessible systems.

## Check a boundary, then ask what would be lost

Each task needs at least one test where a polished but incorrect result would
fool a casual reviewer. For example, an ordinary text contrast checker must
compare unrounded luminance ratios against 4.5. Recompute from the sRGB
components using the [W3C definition](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
Against white, #777777 gives 4.478089… (fail), #767676 gives 4.542225…
(pass) and #81737A gives 4.499922… (fail even when displayed as 4.50).
This fixture establishes the expected result. A finding about a specific site
requires reproducing its behavior.

After 100/100, ask **“If this site disappeared tomorrow, what would we miss?”**
Name a concrete difference for a specific reader, show how it compared with
alternatives, and explain where another option still wins. If we cannot
give a compelling answer, leave the site out.

## Publication and upkeep

No sponsorship, required badge, referral code or backlink exchange. Disclose
relationships and recuse conflicted reviewers. Document our own results
separately. Seek independent review before awarding our own work a label.
Use direct links without referral parameters, embeds or remote icons.
Keep review drafts and raw traces out of the web bundle. Never keep tokens,
session IDs, IP addresses or private inputs in published evidence.

Only approved bilingual entries create a category. Remove the last entry and
the heading disappears. Recheck within 90 days and immediately after a major
change, credible report or broken workflow. Suspend affected listings until
resolved. Keep a dated change record with the reason for withdrawal.

### Record for each candidate

- Task, exact URL, host, operator, conflict check, category, dates, reviewer.
- Primary sources and versions, privacy and license links, unresolved gaps.
- Fixture, expected result, steps, browser/device, dates and repeat results.
- Per step, record data, recipient, purpose, retention, evidence and unknowns.
- Comparisons, limitations, evidence for all ten checks and the editorial decision.
- EN and ES copy, source and policy links, approval, next check, changes.

### Review reminders

Only add approved records to `portal/src/pages/select-reviews.ts`. Check with
`node portal/scripts/check-select-reviews.ts` on Node 24. The weekly workflow
flags incomplete records and reviews due within 14 days. The renderer omits
invalid or incomplete reviews and stops showing a review 90 days after its
check date, measured from midnight UTC. Remove the record immediately when
a failure is confirmed. Removing a published record requires a new deployment.

The reminder does not contact third-party sites, reissue approvals or replace
functional testing. Before listing each site, specify a repeatable regression
test and a safe frequency for it. Re-run the full checks for every renewal.
