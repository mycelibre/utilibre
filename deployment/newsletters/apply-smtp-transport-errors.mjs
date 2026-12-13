import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const smtpListen = "  application.emailServer.listen(25);\n";
const typeAnnotation = ": Error & { code?: string; remoteAddress?: string }";
const originalBundleSha256 =
  "321f5f100bf2305d8257ea9cc50c1c176d6dcf04537a61293f947ed83f386f0c";

export function generatedSmtpGuard(sourcePatch) {
  const block = sourcePatch
    .split("\n")
    .filter((line) => line.startsWith("+") && !line.startsWith("+++ "))
    .map((line) => line.slice(1))
    .join("\n");
  assert(block.includes(typeAnnotation));
  return block.replace(typeAnnotation, "") + "\n";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , sourcePatch, inputFile, outputFile] = process.argv;
  const input = readFileSync(inputFile);
  assert.equal(createHash("sha256").update(input).digest("hex"), originalBundleSha256);
  const compiled = input.toString();
  assert.equal(compiled.split(smtpListen).length, 2);
  const errorHandler = generatedSmtpGuard(readFileSync(sourcePatch, "utf8"));
  writeFileSync(outputFile, compiled.replace(smtpListen, errorHandler + smtpListen));
}
