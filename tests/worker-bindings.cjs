const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

for (const file of ["wrangler.jsonc", "dist/server/wrangler.json"]) {
  test(file + " declares sensitive Worker bindings without plaintext values", () => {
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const name of ["JWT_SECRET", "RAZORPAY_KEY_SECRET"]) {
      assert.ok(config.secrets?.required?.includes(name), file + " must require " + name);
    }
    for (const scope of [config, ...Object.values(config.env ?? {})]) {
      for (const name of ["JWT_SECRET", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]) {
        for (const prefix of ["", "VITE_"]) {
          assert.ok(
            !Object.hasOwn(scope.vars ?? {}, prefix + name),
            file + " must omit " + prefix + name,
          );
        }
      }
    }
  });
}

test("production binding check rejects plaintext, missing and inconsistent metadata", () => {
  const { assess } = require("../scripts/check-worker-bindings.cjs");
  const names = ["JWT_SECRET", "RAZORPAY_KEY_SECRET"];
  const bindings = names.map((name) => ({ name, type: "secret_text" }));
  const listed = new Set(names);
  const blocked = (items, secrets = listed) => assess(items, secrets).some((row) => row.blocked);
  assert.equal(blocked(bindings), false);
  assert.equal(blocked(bindings.slice(1)), true);
  assert.equal(blocked(bindings, new Set()), true);
  assert.equal(blocked(bindings.map((b) => ({ ...b, type: "plain_text" }))), true);
  assert.equal(
    blocked([...bindings, { name: "RAZORPAY_WEBHOOK_SECRET", type: "plain_text" }]),
    true,
  );
});
