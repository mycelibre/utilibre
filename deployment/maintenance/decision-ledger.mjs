import {open, rename, rm} from 'node:fs/promises';

// Parse each entry independently. JSON.parse still checks the complete entry,
// including nesting, escape sequences and number syntax.
export async function* arrayEntries(chunks) {
  let opened = false;
  let closed = false;
  let hasEntry = false;
  let quoted = false;
  let escaped = false;
  let depth = 0;
  let entry = '';
  for await (const chunk of chunks) {
    let start = 0;
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (!opened || closed) {
        if (!opened && c === '[') opened = true;
        else if (!' \t\r\n'.includes(c)) throw new SyntaxError('Expected a JSON array of decisions');
        start = i + 1;
      } else if (quoted) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === '{' || c === '[') depth++;
      else if (depth === 0 && (c === ',' || c === ']')) {
        entry += chunk.slice(start, i);
        if (hasEntry || c === ',' || !/^[ \t\r\n]*$/.test(entry)) {
          yield JSON.parse(entry);
          hasEntry = true;
        }
        closed = c === ']';
        start = i + 1;
        entry = '';
      } else if (c === '}' || c === ']') {
        if (--depth < 0) throw new SyntaxError('Unexpected closing delimiter in decisions');
      }
    }
    entry += chunk.slice(start);
  }
  if (!closed) throw new SyntaxError('Incomplete decision ledger');
}

export async function* readDecisions(path) {
  let file;
  try {
    file = await open(path, 'r');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  try {
    yield* arrayEntries(file.createReadStream({encoding: 'utf8', autoClose: false}));
  } finally {
    await file.close();
  }
}

export async function replaceDecisions(path, accepted) {
  const keys = new Set(accepted.map(row => row.key));
  const temp = path + '.tmp';
  const file = await open(temp, 'w', 0o600);
  let buffer = '[';
  let separator = '\n  ';
  async function append(record) {
    buffer += separator + JSON.stringify(record, null, 2).replaceAll('\n', '\n  ');
    separator = ',\n  ';
    if (buffer.length >= 65536) {
      await file.writeFile(buffer);
      buffer = '';
    }
  }
  try {
    for await (const record of readDecisions(path)) {
      if (!keys.has(record.key)) await append(record);
    }
    for (const record of accepted) await append(record);
    await file.writeFile(buffer + (separator.startsWith(',') ? '\n]\n' : ']\n'));
    await file.sync();
    await file.close();
    await rename(temp, path);
  } catch (error) {
    await file.close();
    await rm(temp, {force: true});
    throw error;
  }
}
