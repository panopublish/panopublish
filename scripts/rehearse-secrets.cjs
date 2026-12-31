// Run after npm run build. No Wrangler config, local dotenv, or remote services.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { randomBytes, createHmac } = require("node:crypto");
const assert = require("node:assert/strict");
const { Miniflare } = require("miniflare");

const random = () => randomBytes(32).toString("hex");
const keySet = () => ({
  JWT_SECRET: random(),
  RAZORPAY_KEY_SECRET: random(),
  RAZORPAY_WEBHOOK_SECRET: random(),
  VITE_RAZORPAY_KEY_ID: "fixture_only",
  RESEND_API_KEY: random(),
});
const required = ["JWT_SECRET", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"];
const output = fs.realpathSync("dist");
let scratch;
const root = path.resolve("dist/server");
const modules = [
  "index.js",
  ...fs
    .readdirSync(path.join(root, "assets"))
    .filter((file) => file.endsWith(".js"))
    .map((file) => "assets/" + file),
].map((file) => ({ type: "ESModule", path: path.join(root, file) }));
let outbound = 0;
// The pause wrapper exists only in this Miniflare instance. Never publish it.
const pause = {
  type: "ESModule",
  path: path.join(root, "standby.js"),
  contents: `import app from "./index.js";
    export default {
      fetch(req, env, ctx) {
        if (req.method !== "GET") return new Response("Paused", {status: 503});
        return app.fetch(req, env, ctx);
      }
    };`,
};
function options(bindings, paused = false) {
  // Staging admission check only. No missing binding can reach the application.
  for (const name of required) if (!bindings[name]) throw Error("Missing " + name);
  if (new Set(required.map((k) => bindings[k])).size !== required.length) throw Error("Shared key");
  return {
    host: "127.0.0.1",
    modulesRoot: root,
    modules: paused ? [pause, ...modules] : modules,
    bindings,
    d1Databases: { DB: "synthetic-only" },
    d1Persist: scratch,
    compatibilityDate: "2025-09-24",
    compatibilityFlags: ["nodejs_compat"],
    outboundService: () => {
      outbound++;
      return new Response(null, { status: 503 });
    },
  };
}

// Exercise the actual handler bodies with an in-memory transport and local D1.
function loadService(file, keys, db, fetch) {
  const source = fs.readFileSync("src/lib/" + file + ".ts", "utf8");
  const js = ts.transpile(source, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
  });
  const exports = {};
  vm.runInNewContext(js, {
    exports,
    crypto,
    btoa,
    atob,
    TextEncoder,
    TextDecoder,
    fetch,
    URL,
    URLSearchParams,
    console: { log() {}, warn() {}, error() {} },
    require(name) {
      if (name === "@supabase/supabase-js" || name === "./razorpay-sync") return {};
      if (name === "./auth-server")
        return { verifyJWT: loadService("auth-server", keys, db, fetch).verifyJWT };
      if (name === "./env")
        return { getEnv: (k) => keys[k], getBinding: (k) => (k === "DB" ? db : undefined) };
      if (name === "@tanstack/react-start")
        return {
          createServerFn: () => ({
            inputValidator: (validate) => ({
              handler: (fn) => (data) => fn({ data: validate(data) }),
            }),
          }),
        };
      throw Error("Unexpected module");
    },
  });
  return exports;
}

async function rehearse() {
  const original = keySet();
  const signed = { ...original, JWT_SECRET: random() };
  const separated = { ...signed, RAZORPAY_WEBHOOK_SECRET: random() };
  const current = { ...separated, RAZORPAY_KEY_SECRET: random() };
  for (const k of required) assert.throws(() => options({ ...current, [k]: "" }), /Missing/);
  assert.throws(
    () => options({ ...current, RAZORPAY_WEBHOOK_SECRET: current.RAZORPAY_KEY_SECRET }),
    /Shared/,
  );
  scratch = fs.mkdtempSync(path.join(output, "rotation-fixture-"));
  let mf = new Miniflare(options(original));
  const holds = [];
  let db,
    auth,
    emails = 0,
    unexpected = 0;
  const email = "rotation@example.invalid";
  const password = random(),
    replacement = random();
  const mail = async (url, req) => {
    if (url !== "https://api.resend.com/emails" || JSON.parse(req.body).to[0] !== email) {
      unexpected++;
      throw Error("Unexpected mail destination");
    }
    emails++;
    return new Response(null, { status: 201 });
  };
  async function start(keys, paused = false) {
    const next = options(keys, paused);
    await mf.dispose();
    mf = new Miniflare(next);
    db = await mf.getD1Database("DB");
    auth = loadService("auth-server", keys, db, mail);
  }
  const one = (sql) => db.prepare(sql).first();
  const run = (sql) => db.prepare(sql).run();
  const login = async (password) => {
    const result = await auth.customSignIn({ identifier: email, password });
    assert.ok(result.data?.session?.access_token, "Synthetic sign-in");
    return result.data.session.access_token;
  };
  const reset = async () => {
    const { data } = await auth.customResetPasswordRequest({ email });
    const { code } = await one("SELECT code FROM password_reset_tokens");
    return (await auth.customVerifyResetCode({ userId: data.userId, code })).data.resetToken;
  };
  const end = Math.floor(Date.now() / 1000) + 30 * 86400;
  const state = () =>
    one(`SELECT p.credits, p.billing_cycle_tours_used AS used, p.plan,
    s.end_date AS term, s.status, (SELECT count(*) FROM referral_commissions) AS commissions
    FROM profiles p JOIN subscriptions s ON s.user_id=p.id WHERE p.id='buyer' AND s.id='s'`);
  async function deliver(key, event, period, payment) {
    const body = JSON.stringify({
      event,
      payload: {
        subscription: { entity: { id: "sub_fixture", current_end: period } },
        payment: { entity: { id: payment, amount: 149900 } },
      },
    });
    const signature = createHmac("sha256", key).update(body).digest("hex");
    const r = await mf.dispatchFetch("https://staging.invalid/api/razorpay/webhook", {
      method: "POST",
      body,
      headers: { "content-type": "application/json", "x-razorpay-signature": signature },
    });
    await r.text();
    return r.status;
  }
  try {
    db = await mf.getD1Database("DB");
    const schema = fs.readFileSync("d1-schema.sql", "utf8");
    for (const table of [
      "users",
      "profiles",
      "pending_users",
      "password_reset_tokens",
      "subscriptions",
      "referral_codes",
      "referral_attributions",
      "referral_commissions",
    ]) {
      const definition = schema
        .split("CREATE TABLE IF NOT EXISTS " + table + " (")[1]
        .split(");")[0];
      await run("CREATE TABLE " + table + " (" + definition + ")");
    }
    auth = loadService("auth-server", original, db, mail);
    const signup = await auth.customSignUp({ email, password });
    const { code } = await one("SELECT code FROM pending_users");
    const userId = signup.data.userId;
    assert.ok((await auth.customVerifyEmail({ userId, code })).data?.session);
    assert.equal((await one("SELECT plan FROM profiles")).plan, "trial");
    const previousSession = await login(password),
      previousReset = await reset();
    assert.ok((await auth.verifyJWT(previousSession, original.JWT_SECRET))?.sub === userId);
    await start(signed);
    assert.ok(!(await auth.verifyJWT(previousSession, signed.JWT_SECRET)));
    assert.ok(
      (await auth.customUpdatePassword({ token: previousReset, password: replacement })).error,
    );
    await login(password);
    assert.ok(
      (await auth.customUpdatePassword({ token: await reset(), password: replacement })).data
        .success,
    );
    const activeSession = await login(replacement);
    assert.equal(emails, 3);
    console.log("PASS trial, sign-in, session cutover, reset reissue and new password");
    await run(
      "INSERT INTO profiles(id,plan,credits) VALUES ('buyer','pro',20),('ref','trial',0),('control','basic',9)",
    );
    await run(
      "INSERT INTO subscriptions(id,user_id,plan,razorpay_subscription_id,amount_inr) VALUES ('s','buyer','pro','sub_fixture',1499)",
    );
    await run(
      "INSERT INTO referral_attributions(id,referred_user_id,referrer_user_id,attributed_code) VALUES ('a','buyer','ref','fixture')",
    );
    await start(separated);
    const initial = await state();
    assert.equal(
      await deliver(original.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", end, "pay_1"),
      400,
    );
    assert.deepEqual(await state(), initial);
    assert.equal(
      await deliver(separated.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", end, "pay_1"),
      200,
    );
    assert.equal((await state()).commissions, 1);
    assert.equal((await state()).term, new Date(end * 1000).toISOString());
    console.log(
      "PASS independent webhook key, retired signature rejected, current renewal recorded",
    );
    await start(current);
    const before = await state();
    let calls = 0;
    const provider = async (url, request) => {
      if (url !== "https://api.razorpay.com/v1/subscriptions/sub_fixture") {
        unexpected++;
        throw Error("Unexpected provider operation");
      }
      calls++;
      const expected =
        "Basic " + btoa(current.VITE_RAZORPAY_KEY_ID + ":" + current.RAZORPAY_KEY_SECRET);
      if (request.headers.Authorization !== expected) return new Response(null, { status: 401 });
      return Response.json({ status: "active", current_end: end, paid_count: 1 });
    };
    const sync = (keys) =>
      loadService("razorpay-sync", keys, db, provider).syncExpiredUserSubscription(
        db,
        "buyer",
        true,
      );
    assert.ok((await sync(separated)) === null);
    assert.deepEqual(await state(), before);
    assert.ok((await sync(current)).renewed === false);
    assert.equal(calls, 2);
    assert.deepEqual(await state(), before);
    console.log("PASS mock API cutover, old API key rejected, no double renewal on sync");
    // Simulated abort: reject incomplete configuration, reload the same local
    // application with the approved fresh keys and retain the existing ledger.
    assert.throws(() => options({ ...current, JWT_SECRET: "" }), /Missing/);
    await start(current, true);
    assert.equal(
      await deliver(
        current.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        end + 86400,
        "pay_pause",
      ),
      503,
    );
    assert.deepEqual(await state(), before);
    const pricing = await mf.dispatchFetch("https://staging.invalid/pricing/", {
      headers: { accept: "text/html" },
    });
    assert.equal(pricing.status, 200);
    assert.ok((await pricing.text()).includes("<h1"));
    console.log(
      "PASS local standby Worker returned 503 for payment writes and kept pricing readable",
    );
    await start(current);
    assert.deepEqual(await state(), before);
    assert.ok((await auth.verifyJWT(activeSession, current.JWT_SECRET))?.sub === userId);
    await login(replacement);
    assert.ok((await sync(current)).renewed === false);
    console.log("PASS configuration recovery, fresh credentials retained, synthetic D1 preserved");
    const next = end + 86400;
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", next, "pay_pause"),
      200,
    );
    assert.equal((await state()).term, new Date(next * 1000).toISOString());
    assert.equal((await state()).commissions, 2);
    console.log("PASS resumed delivery after pause recorded one additional commission");
    // A test checkout after recovery. All provider responses stay in this process.
    const checkout = loadService("functions-server", current, db, async (url, req) => {
      const expected =
        "Basic " + btoa(current.VITE_RAZORPAY_KEY_ID + ":" + current.RAZORPAY_KEY_SECRET);
      if (req.method !== "POST" || req.headers.Authorization !== expected) {
        unexpected++;
        throw Error("Unexpected checkout request");
      }
      if (url === "https://api.razorpay.com/v1/subscriptions")
        return Response.json({ id: "sub_mock" });
      if (url === "https://api.razorpay.com/v1/orders" && JSON.parse(req.body).amount === 40000)
        return Response.json({ id: "order_mock" });
      unexpected++;
      throw Error("Unexpected checkout destination");
    }).handleRazorpayServerFn;
    const sub = await checkout({
      action: "create_subscription",
      token: activeSession,
      plan_name: "basic",
    });
    assert.equal(sub.subscription_id, "sub_mock");
    const purchase = { user_id: "buyer", credits_count: 4 };
    const order = await checkout({ ...purchase, action: "create_order" });
    assert.equal(order.order_id, "order_mock");
    const receipt = createHmac("sha256", current.RAZORPAY_KEY_SECRET)
      .update("order_mock|pay_mock")
      .digest("hex");
    const verified = await checkout({
      ...purchase,
      action: "verify_order_payment",
      razorpay_order_id: order.order_id,
      razorpay_payment_id: "pay_mock",
      razorpay_signature: receipt,
    });
    assert.ok(verified.success);
    assert.equal(
      (await one("SELECT count(*) AS n FROM subscriptions WHERE plan='pay_as_you_go'")).n,
      1,
    );
    await run("UPDATE profiles SET billing_cycle_tours_used=3 WHERE id='buyer'");
    console.log("PASS mock subscription checkout and four-credit order");
    const used = await state();
    assert.equal(used.credits, 24);
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", next, "pay_pause"),
      200,
    );
    const duplicate = await state();
    if (duplicate.credits !== used.credits || duplicate.used !== used.used)
      holds.push(
        "Repeated charge changed credits/usage from " +
          used.credits +
          "/" +
          used.used +
          " to " +
          duplicate.credits +
          "/" +
          duplicate.used,
      );
    assert.equal(duplicate.commissions, used.commissions);
    const lateEnd = end;
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", lateEnd, "pay_1"),
      200,
    );
    const delayed = await state();
    assert.equal(delayed.commissions, used.commissions);
    if (delayed.term !== duplicate.term)
      holds.push(
        "Delayed charge moved the term by " +
          (Date.parse(delayed.term) - Date.parse(duplicate.term)) / 86400000 +
          " days",
      );
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.cancelled", end, "pay_1"),
      200,
    );
    assert.equal((await state()).status, "cancelled");
    assert.equal((await one("SELECT credits FROM profiles WHERE id='control'")).credits, 9);
    assert.equal(outbound + unexpected, 0);
    console.log("PASS cancellation status, control credits and outbound isolation");
  } finally {
    await mf.dispose();
  }
  for (const reason of holds) console.log("HOLD", reason);
  if (holds.length) process.exitCode = 1;
  else console.log("Local checks passed. Production approval remains separate.");
}
rehearse()
  .finally(() => {
    if (!scratch) return;
    const actual = fs.realpathSync(scratch);
    if (
      path.dirname(actual) !== output ||
      !/^rotation-fixture-[a-zA-Z0-9]{6}$/.test(path.basename(actual))
    )
      throw Error("Unexpected fixture path");
    fs.rmSync(actual, { recursive: true, maxRetries: 4 });
    console.log("PASS disposed local fixture");
  })
  .catch((error) => {
    // Never serialize credentials, request bodies or server responses.
    console.error(
      "Rehearsal incomplete",
      error.name,
      error.stack?.split("\n").find((s) => s.includes("rehearse-secrets.cjs")),
    );
    process.exitCode = 2;
  });
