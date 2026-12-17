import assert from 'node:assert/strict';
import test from 'node:test';
import { singleImportedFile, workspacePath } from './penpot-import.mjs';

const id = '11111111-2222-4333-8444-555555555555';
test('the legacy array and Penpot 2.19.5 Transit map identify one imported document', () => {
  for (const value of [id, '~u' + id]) {
    assert.equal(singleImportedFile([value]), id);
    assert.equal(singleImportedFile({'~:file-ids': [value], '~:resolution': {}}), id);
  }
});
test('unknown, empty, malformed and ambiguous import results fail closed', () => {
  for (const result of [null, {}, {'~:id': id}, [], [true], ['~u'], [id, id], [id + '/'],
                         {'~:file-ids': id}, {'~:file-ids': []}, {'~:file-ids': [id, id]}]) {
    assert.throws(() => singleImportedFile(result), /one Penpot import UUID/);
  }
});

test('the 2.19.5 workspace opens the imported page in the destination team', () => {
  const team = id.replace('1111','2222');
  const project = id.replace('1111','3333');
  const page = id.replace('1111','4444');
  const design = {id, projectId: project, data: {pages: [page]}};
  const link = new URL(workspacePath('2.19.5', team, design), 'http://127.0.0.1:8080');
  assert.equal(link.hash, '');
  assert.deepEqual(Object.fromEntries(link.searchParams), {
    screen: 'workspace', 'team-id': team, 'project-id': project, 'file-id': id, 'page-id': page,
  });
  assert.throws(() => workspacePath('future', team, design), /Unknown/);
  assert.throws(() => workspacePath('2.19.5', '', design), /identifier/);
  assert.throws(() => workspacePath('2.19.5', team, {id, projectId: project}), /identifier/);
  for (const version of ['2.18.2','2.18.3']) {
    assert.equal(workspacePath(version, undefined, {id, projectId: project}), '/#/workspace/' + project + '/' + id);
    assert.throws(() => workspacePath(version, team, {...design, id: 'bad'}), /identifier/);
  }
});
