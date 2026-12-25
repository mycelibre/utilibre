# Withdrawing Utilibre login services

This release withdraws the hosted Donetick, KitchenOwl, Wakapi and Grist
applications. Each required an approved Utilibre identity for the primary
workflow. Joining a household or circle and setting up a Wakapi editor
required an account. Grist had a mandatory OAuth proxy. Keep Actual Budget
for local work. Candlr, Projects and TRIP support guest access through
shared calendars, public boards and shared trips respectively.

## Before the switch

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

## Activation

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
