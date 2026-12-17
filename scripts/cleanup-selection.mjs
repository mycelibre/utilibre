// Pure selection rules shared by the existing operator-only cleanup commands.
export function oldEnough(value, hours) {
  const match = /^(\d+) (hours?|days?|weeks?|months?) ago$/.exec(value || '');
  if (!match) return false;
  const unit = match[2].replace(/s$/, '');
  return Number(match[1]) * { hour: 1, day: 24, week: 168, month: 672 }[unit] >= hours;
}

export function retirableDangling(image, protectedIds, now = Date.now()) {
  return /^sha256:[a-f0-9]{64}$/.test(image.Id || '') && !protectedIds.has(image.Id) &&
    (image.RepoTags === null || Array.isArray(image.RepoTags) && !image.RepoTags.length) &&
    (image.RepoDigests === null || Array.isArray(image.RepoDigests) && !image.RepoDigests.length) &&
    now - Date.parse(image.Created) > 7 * 86400000;
}

export function disposableCache(row, olderBuilds, sizeBytes) {
  return row.Reclaimable === true && oldEnough(row.LastUsedAt, olderBuilds ? 168 : 12) &&
    (olderBuilds ? ['regular', 'source.local'].includes(row.Type) :
      row.Shared === false && row.Type === 'regular' && sizeBytes >= 50 * 1024 ** 2);
}

export function needsCacheReclaim(freeBytes) {
  return Number.isSafeInteger(freeBytes) && freeBytes >= 0 && freeBytes < 80 * 1024 ** 3;
}

// BuildKit refreshes parent usage times as children are removed. Establish
// age on the intact graph and keep all ancestors of anything we are keeping.
export function pressureCache(row, hours = 72) {
  return [24,72].includes(hours) && row.Type === 'regular' && row.Reclaimable === true &&
    row.Mutable === false && typeof row.Shared === 'boolean' && oldEnough(row.LastUsedAt, hours);
}

export function pressurePlan(rows, hours) {
  const index = new Map(rows.map(r => [r.ID, r]));
  if (index.size !== rows.length || rows.some(r => !/^[a-z0-9]{20,32}$/.test(r.ID) ||
    !Number.isSafeInteger(r.UsageCount) || r.UsageCount < 0 ||
    (r.Parents !== null && (!Array.isArray(r.Parents) || r.Parents.some(id => !index.has(id)))))) {
    throw Error('Incomplete BuildKit graph');
  }
  const keep = new Set(rows.filter(r => !pressureCache(r, hours)).map(r => r.ID));
  // Set iteration visits newly appended parents, including shared base layers.
  for (const id of keep) for (const parent of index.get(id).Parents ?? []) keep.add(parent);
  return rows.filter(r => !keep.has(r.ID));
}

export function pressureFilters(records, hours = 72) {
  const ids = new Set(records.map(r => r.ID));
  if (!ids.size || ids.size > 2000 || ids.size !== records.length ||
    records.some(r => !pressureCache(r, hours) || !/^[a-z0-9]{20,32}$/.test(r.ID))) {
    throw Error('Invalid build cache selection');
  }
  return ['--filter', `id~=^(${[...ids].join('|')})$`, '--filter', 'type=regular'];
}

export function verifyPressurePreview(planned, preview, hours = 72) {
  pressureFilters(planned, hours);
  pressureFilters(preview, hours);
  const items = new Map(planned.map(r => [r.ID, r]));
  if (preview.length !== items.size || preview.some(r => {
    const old = items.get(r.ID);
    return !old || old.UsageCount !== r.UsageCount || old.CreatedAt !== r.CreatedAt ||
      old.Shared !== r.Shared || JSON.stringify(old.Parents) !== JSON.stringify(r.Parents);
  })) throw Error('BuildKit preview changed. Rerun the selection before pruning.');
}
