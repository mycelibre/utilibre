# Withdrawing Utilibre login services

Before proposing any group or running withdrawal steps, apply the
[LibRedirect hold](public-instance-submissions.md#libredirect-withdrawal-check) to every service and alias. Stop on any match or unresolved coverage.

The first release withdrew the hosted Donetick, KitchenOwl, Wakapi and Grist
applications. Each required an approved Utilibre identity for the primary
workflow. Joining a household or circle and setting up a Wakapi editor
required an account. Grist had a mandatory OAuth proxy. The [participation review](account-access.md) distinguishes local work,
guest contributions and public viewing. A release manifest describes the
intended state. Confirm actual access independently.

## Participation review, 26 December

Apply each group separately. Group A covers ByteStash, Candlr, Linkding,
OpenGist, Projects and TRIP. Group B covers Penpot and Reactive Resume.
Neither group authorizes changes to sign-in itself, accounts, retained
data, the public edge or external monitoring. Preserve OpenResume, Actual,
Rallly, Vikunja, Wishlist and Bookplate.

1. Repeat the checks below. Require successful CI for the exact revision.
   Compare the read-only selection of the latest verified native backups
   against each expected class. Group A requires bytestash, records,
   linkding, opengist, projects and trip. Group B requires expanded,
   including both dumps and the asset tree. Require fresh matching receipts
   and no intervening activity or unexplained links. Do not mix the groups
   or treat an unverified archive as clearance. Keep expiry suspended.
2. Save the private configuration, prior checkout, container identities and
   monitor state. Confirm the effective units and overrides, available space,
   mounts, approved listener bindings, idle backup state and rollback assets.
   Pause affected schedules for the switch and resume exactly those previously
   active even on failure. Do not interrupt an active snapshot. For TRIP stop
   its dedicated systemd service **before** switching files so the original
   Compose project can stop all three components. Preserve the mount and
   firewall. Verify app and proxy are stopped.
3. In the matching private portal settings remove the group IDs from
   ENABLED_SERVICES and LISTED_SERVICES. Remove only the PUBLIC_* variables
   dropped by that release's .env.example. Use the same Compose project,
   private env and file as the original installation for each command.
   For group A use `docker compose --profile retired-account stop SERVICE`
   for bytestash, linkding and opengist in their respective community
   projects, app in projects, and candlr in records. Keep both databases
   and Bookplate running. Recreate only each gateway with
   `docker compose up -d --no-deps --force-recreate gateway`. For TRIP
   use `docker compose create --force-recreate gateway` with its
   runtime env before starting the dedicated service. It uses --no-recreate.
   Check its unit stays active and only the new gateway runs.
4. Only with group B clearance, stop resume, penpot-frontend, penpot-backend,
   penpot-admin-console, penpot-exporter and penpot-valkey with the retirement
   profile. Confirm the ports are free and start only resume-gateway and
   penpot-gateway with --no-deps. Keep resume-db, penpot-db, Actual and the
   Wakapi gateway intact. Never resume stale backup state from another
   release. Resolve it before the switch.
5. Check every replaced local listener, including a former API path, for
   bilingual 410 and no-store. Recheck the Candlr source route, Grist 410,
   Bookplate and unaffected container IDs. Activate the matching portal.
   Verify both languages, saved links, recovery guidance and the exact
   operational checklist. Pause matching local checks only and retain their
   history. Coordinate the [outside checks](../deployment/community/external-kuma/README.md)
   separately. Inspect the next normal backup and verification for each
   retained class. A local response cannot establish external status.
6. On mismatch halt and reverse the affected group before resuming timers.
   Stop the TRIP unit or conflicting replacement listeners first. Restore
   the previous pinned Compose files, startup boundary, backup helpers,
   portal settings and image together. Recreate the original TRIP gateway
   before restarting the unit. Start only previously running writers and
   their own dependencies, restore their original gateways, check readiness
   and restore the saved monitor state. Keep mounts, volumes, shared login
   and source archives unchanged. Never roll back retained data to perform
   this switch.

### Expanded backups after withdrawal

The scheduled account job still snapshots both PostgreSQL databases, the
Penpot assets and the résumé directory alongside the Actual and retained
Wakapi files. Keep the two database containers running. Only Actual may
be stopped and started by the expanded producer. An unexpected retired
writer stops the job before publication. Check the original service
profile and the recovery state before retrying. Never restart a retired
writer to make a backup pass.

Check the next account backup and its independent selection under the
[storage job lock](../deployment/storagebox/RETENTION.md). Require both
dumps and the full file set. A fresh receipt leaves earlier generation
holds in place. If the gateway change must be reversed, restore the
matching backup job and its writer list before resuming the timers.

## First release, 25 December

### Before the switch

1. Follow [the private review](account-access.md#before-withdrawing-an-endpoint)
   for each application. Check the native sessions, identity grants, invitations,
   editor keys, documents, shares, attachments and prior sign-in methods.
   Account requests alone do not measure usage. Stop for unresolved ownership
   or another person's data. Give notice and provide export help in that case.
2. Record the selected commit, portal and gateway image IDs, app image IDs,
   existing Compose profiles and ports, private configuration hashes, last
   successful backup and verification status. Keep copies private. Check
   the actual installed jobs and overrides. Avoid concurrent scheduled backups,
   image changes and scans. Confirm that the retained data mounts exist.
   Do not start a new backup class or change expiry to hide a failed check.
3. Rehearse the gateways and portal with fictional settings. Compare all
   unaffected routes, source files, application images and backup selections.
   Keep the edge, TLS, domain names, shared identity and existing data intact.
   Never invoke a stack-wide stop, remove volumes or use --remove-orphans.

### Activation

- In the private portal configuration remove only the four service IDs from
  ENABLED_SERVICES and LISTED_SERVICES. Remove PUBLIC_DONETICK_URL,
  PUBLIC_KITCHEN_URL, PUBLIC_GRIST_URL, PUBLIC_WAKAPI_URL and
  PUBLIC_WAKAPI_HOST. Retain the old settings privately for rollback.
  Activate the tested portal image for this revision.
- In the records project recreate only gateway with --no-deps. Confirm
  Candlr and Bookplate still work and the Grist path returns 410.
  Stop only grist and grist-auth. Recreate only gateway in each of
  donetick and kitchenowl. Stop only their app service. In expanded,
  stop wakapi before starting wakapi-gateway because they share a host
  port. Select --profile retired-account explicitly when targeting a
  disabled service. Check the bound ports and container IDs before and
  after each step. Use the existing project names and private env files.
- Keep the original application containers stopped and the images pinned.
  The four routes return bilingual HTTP 410, including former API paths.
  Keep [published source](https://tools.utilibre.org/utilibre-source/) available.
  Existing editor installations should remove their old Wakapi connection.
  Do not revoke a shared login, remove a group or change an unrelated client.
- Coordinate the outside Kuma operator separately. Pause only the four old
  HTTP monitors, retain history and remove them from public status groups.
  Reconcile the independent [inventory](../deployment/community/external-kuma/README.md)
  with the effective IDs. A manifest edit does not change remote monitors.
  Keep the independent scheduler checks and all retained alerts active.

## Recovery and maintenance

The original state stays in its existing protected location. There is no
authorization to erase it. Continue the native schedules and the existing
[backup gates](../deployment/storagebox/RETENTION.md). Records and expanded
still include Grist and Wakapi in their archives. KitchenOwl takes its
SQLite copy directly. Donetick checks for a live mount before and after
copying its offline SQLite database and file tree. Inspect the next real
producer, verification and full-set upload separately. Never issue a
historical verification receipt to bypass a hold.

Keep scanning the running gateways and all remaining applications. The two
Grist sandbox collectors resume if Grist returns. Keep old decisions, source
locks and prior evidence. Only a fresh complete inventory and scan can
establish the resulting queue.

## Rollback

Stop the switch on unexpected data, missing source, a failed route, a
dependent service change or an unhealthy gateway. Preserve both sets of
evidence. Restore the exact previous files for the affected component from
the pre-switch release in a separate directory. For Wakapi stop only the
replacement gateway first. Restore the previous Donetick backup helper
when restoring the writer. Start only the affected pinned app and its own
authentication proxy where applicable, with its original mount and firewall
rules. Recreate its original gateway, verify sign-in, a fictional task and
the backup job, then restore its approved monitor and portal configuration.
Roll back the portal using the previous immutable image and matching Compose
file. Keep the 25 December backup safeguards in force. No database or
off-site restore is part of this reversal.
