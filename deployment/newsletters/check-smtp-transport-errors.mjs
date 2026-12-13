import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { generatedSmtpGuard } from "./apply-smtp-transport-errors.mjs";

const sourcePatch = readFileSync(
  new URL("./smtp-transport-errors.patch", import.meta.url),
  "utf8",
);
const guard = generatedSmtpGuard(sourcePatch);

function setup() {
  const server = new EventEmitter();
  const warnings = [];
  let now = 100_000;
  runInNewContext(guard, {
    application: { emailServer: server },
    Date: { now: () => now },
    console: { warn: (message) => warnings.push(message) },
  });
  return { server, warnings, advance: (elapsed) => (now += elapsed) };
}

test("ordinary peer transport errors remain connection scoped", () => {
  const { server, warnings, advance } = setup();
  for (const code of [
    "ERR_SSL_SSLV3_ALERT_CERTIFICATE_EXPIRED",
    "ERR_TLS_HANDSHAKE_TIMEOUT",
    "TLSError",
    "SocketError",
    "ECONNRESET",
    "EPIPE",
    "ETIMEDOUT",
  ]) {
    const error = { code, remoteAddress: "192.0.2.9", message: "private fixture detail" };
    assert.doesNotThrow(() => server.emit("error", error));
  }
  assert.deepEqual(warnings, ["SMTP peer transport closed."]);
  advance(60_000);
  server.emit("error", { code: "SocketError", remoteAddress: "192.0.2.9" });
  assert.equal(warnings.length, 2);
});

test("listener and unexpected errors remain fatal without private error text", () => {
  const { server, warnings } = setup();
  assert.throws(
    () => server.emit("error", { code: "EADDRINUSE", message: "private fixture detail" }),
    /^Error: SMTP service error \(EADDRINUSE\)$/,
  );
  assert.throws(
    () => server.emit("error", { code: "ERR_TLS_HANDSHAKE_TIMEOUT" }),
    /SMTP service error \(ERR_TLS_HANDSHAKE_TIMEOUT\)/,
  );
  assert.throws(
    () => server.emit("error", { code: "unexpected private detail", remoteAddress: "192.0.2.9" }),
    /^Error: SMTP service error$/,
  );
  assert.deepEqual(warnings, []);
});
