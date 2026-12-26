// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
export const writers = Object.freeze(['actual']);
const retired = new Set(['resume', 'penpot-frontend', 'penpot-backend', 'penpot-admin-console',
  'penpot-exporter', 'penpot-valkey', 'wakapi']);

export function checkWriters(docker, compose) {
  const running = docker(...compose, '--profile', 'retired-account', 'ps', '--status', 'running', '--services')
    .trim().split(/\s+/);
  if (running.some(name => retired.has(name))) throw Error('A withdrawn expanded service is running');
  return running.filter(name => writers.includes(name));
}
