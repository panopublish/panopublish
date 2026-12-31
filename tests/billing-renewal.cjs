// The rehearsal starts a local Worker and disposable D1 database after npm run build.
const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");

test("synthetic Worker renewal, concurrent retries, D1 rollback and recovery", () => {
  const output = execFileSync(process.execPath, ["scripts/rehearse-secrets.cjs"], {
    cwd: path.resolve(__dirname, ".."),
    encoding: "utf8",
    windowsHide: true,
  });
  for (const check of [
    "PASS duplicate charge",
    "PASS delayed charge",
    "PASS concurrent new-term",
    "PASS D1 rollback",
    "PASS matching-term sync",
    "PASS old subscription",
    "PASS disposed local fixture",
  ])
    assert.ok(output.includes(check), check);
});
