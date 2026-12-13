import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { observe } from './service-recovery.mjs';

export const editors = ['microstudio', 'graphite'];
const stateDirectory = '/var/lib/utilibre-release-journeys';
const maxAge = 15 * 60_000;

export function journeyIssue(editor, sample, now = Date.now()) {
  if (!Number.isFinite(sample?.checkedAt) || sample.checkedAt > now + 60_000 ||
      now - sample.checkedAt > maxAge || !Number.isInteger(sample.failures) || sample.failures < 0 ||
      !sample.checks?.journey || (sample.failures === 0) !== (sample.checks.journey === 'ok')) {
    return `Browser journey monitoring is unavailable or stale: ${editor}`;
  }
  return sample.failures >= 2 ? `Anonymous browser journey failed: ${editor}` : null;
}

export async function readJourney(editor, directory = stateDirectory) {
  if (!editors.includes(editor)) throw Error('Unknown editor');
  try {
    return JSON.parse(await readFile(`${directory}/${editor}.json`, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

// systemd invokes ExecStopPost with the final result, including timeout and OOM.
export async function recordJourney(editor, serviceResult, directory = stateDirectory, now = Date.now()) {
  if (!serviceResult || !/^[a-z-]+$/.test(serviceResult)) throw Error('Missing native service result');
  const previous = await readJourney(editor, directory);
  const journey = serviceResult === 'success' ? 'ok' : serviceResult;
  const sample = observe(previous ?? {}, { journey }, now);
  const file = `${directory}/${editor}.json`;
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(sample) + '\n', { mode: 0o600, flag: 'wx' });
  await rename(temporary, file);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await recordJourney(process.argv[2], process.env.SERVICE_RESULT);
}
