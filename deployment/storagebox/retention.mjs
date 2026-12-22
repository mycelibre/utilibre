// Native Restic policy approved by the owner on 10 October 2026.
// Group by host/tags, NOT changing timestamped source paths. Other groups stay intact.
export const retentionArgs = Object.freeze([
  'forget', '--json', '--host', 'utilibre-vm', '--tag', 'native-app-snapshots',
  '--group-by', 'host,tags', '--keep-daily', '7', '--keep-weekly', '4',
]);

export function validatePlan(raw, protectedSnapshot) {
  const groups = JSON.parse(raw);
  if (!Array.isArray(groups) || groups.length !== 1) throw Error('Unexpected retention groups');
  const group = groups[0];
  const scoped = value => value.hostname === 'utilibre-vm' &&
    Array.isArray(value.tags) && value.tags.length === 1 && value.tags[0] === 'native-app-snapshots';
  if (!scoped({ ...group, hostname: group.host }) || !Array.isArray(group.keep) || !group.keep.length ||
      (group.remove != null && !Array.isArray(group.remove))) throw Error('Unsafe retention scope');
  const keep = group.keep, remove = group.remove || [];
  const seen = new Set();
  for (const snapshot of [...keep, ...remove]) {
    if (!scoped(snapshot) || !/^[a-f0-9]{64}$/.test(snapshot.id) || seen.has(snapshot.id))
      throw Error('Unsafe retention snapshot');
    seen.add(snapshot.id);
  }
  if (!/^[a-f0-9]{8,64}$/.test(protectedSnapshot || '') ||
      !keep.some(snapshot => snapshot.id.startsWith(protectedSnapshot)))
    throw Error('Fresh backup not protected by retention');
  return { keep: keep.map(s => s.id), remove: remove.map(s => s.id) };
}

export function applyRetention(run, protectedSnapshot) {
  const preview = validatePlan(run([...retentionArgs, '--dry-run']), protectedSnapshot);
  // Reapply the exact same native policy after the preview, only following a successful backup/check.
  const applied = validatePlan(run(retentionArgs), protectedSnapshot);
  if (JSON.stringify(applied) !== JSON.stringify(preview)) throw Error('Retention changed since preview');
  // Always retry physical cleanup, including leftovers from an interrupted earlier prune.
  // Cap repacking work; referenced data in all remaining snapshot groups stays protected.
  run(['prune', '--quiet', '--max-repack-size', '256M', '--max-unused', '5%']);
  run(['check', '--quiet']);
  return { policy: '7 daily + 4 weekly; host/tags grouped', kept: applied.keep.length,
    removed: applied.remove, metadataChecked: true };
}

// A count alone can retain a copy for years after missed runs. Use UTC elapsed
// time as a second ceiling, and pass only the reviewed full IDs to forget.
export function boundedPlan(raw, protectedSnapshot, now) {
  const validated = validatePlan(raw, protectedSnapshot);
  const [{ keep, remove }] = JSON.parse(raw);
  const snapshots = [...keep, ...(remove || [])];
  const fresh = snapshots.filter(s => s.id.startsWith(protectedSnapshot));
  const age = s => now - Date.parse(s.time);
  if (!Number.isFinite(now) || fresh.length !== 1 || age(fresh[0]) > 36 * 3600000 ||
      snapshots.some(s => !Number.isFinite(age(s)) || age(s) < -300000))
    throw Error('Invalid snapshot clock or ambiguous receipt');
  const retained = keep.filter(s => age(s) < 28 * 86400000).map(s => s.id).sort();
  const expired = snapshots.map(s => s.id).filter(id => !retained.includes(id)).sort();
  if (retained.length < 2 && expired.length) throw Error('Need another recent recovery point');
  if (expired.length !== validated.keep.length + validated.remove.length - retained.length)
    throw Error('Unexpected retention count');
  return { keep: retained, remove: expired };
}

export function applyBoundedRetention(run, protectedSnapshot, now = Date.now()) {
  const preview = () => boundedPlan(run([...retentionArgs, '--dry-run']), protectedSnapshot, now);
  const plan = preview();
  if (JSON.stringify(plan) !== JSON.stringify(preview())) throw Error('Retention changed since preview');
  if (plan.remove.length) run(['forget', '--quiet', ...plan.remove]);
  const after = preview();
  if (after.remove.length || JSON.stringify(after.keep) !== JSON.stringify(plan.keep))
    throw Error('Unexpected remaining snapshots');
  run(['prune', '--quiet', '--max-repack-size', '256M', '--max-unused', '0']);
  run(['check', '--quiet']);
  return { policy: '7 daily + 4 weekly, capped at 28 days', kept: plan.keep.length,
    removed: plan.remove, metadataChecked: true };
}
