const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// The fixture imports exactly one document. Never select a random file in a batch.
export function singleImportedFile(result) {
  const ids = Array.isArray(result) ? result : result?.['~:file-ids'];
  if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== 'string' ||
      !uuid.test(ids[0].replace(/^~u/, ''))) {
    throw new Error('Expected one Penpot import UUID');
  }
  return ids[0].replace(/^~u/, '');
}

export function workspacePath(version, teamId, design) {
  const { projectId, id, data } = design;
  const legacy = version === '2.18.2' || version === '2.18.3';
  if (!legacy && version !== '2.19.5') throw new Error('Unknown Penpot routing version');
  const pageId = data?.pages?.[0];
  const required = legacy ? [projectId, id] : [teamId, projectId, id, pageId];
  if (!required.every(v => typeof v === 'string' && uuid.test(v))) {
    throw new Error('Missing Penpot workspace identifier');
  }
  if (legacy) return `/#/workspace/${projectId}/${id}`;
  return '/?' + new URLSearchParams({
    screen: 'workspace', 'team-id': teamId, 'project-id': projectId, 'file-id': id, 'page-id': pageId,
  });
}
