// Run after npm run build. No Wrangler config, local dotenv, or remote services.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { randomBytes, createHmac } = require("node:crypto");
const assert = require("node:assert/strict");
const { isDeepStrictEqual } = require("node:util");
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
      if (name === "@supabase/supabase-js") return {};
      if (name === "./razorpay-sync") return loadService("razorpay-sync", keys, db, fetch);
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
  let cycles;
  if (process.argv.includes("--razorpay-test")) {
    const { readCycles, credentialFile } = require("./razorpay-test-invoices.cjs");
    try {
      cycles = await readCycles(credentialFile());
    } catch (error) {
      const allowed =
        /^(Dedicated Razorpay Test file unavailable|Dedicated Test credentials required|Synthetic Test subscription ID required|Two distinct paid INR test cycles required|Test invoice lookup failed \(HTTP \d{3}\))$/;
      console.error(
        allowed.test(error.message) ? error.message : "Razorpay Test lookup unavailable",
      );
      process.exitCode = 2;
      return;
    }
  }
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
    one(`SELECT p.credits, p.billing_cycle_tours_used AS used, p.plan, p.trial_ends_at AS validity,
    s.end_date AS term, s.status, (SELECT count(*) FROM referral_commissions) AS commissions
    FROM profiles p JOIN subscriptions s ON s.user_id=p.id WHERE p.id='buyer' AND s.id='s'`);
  async function deliver(key, event, period, payment, amount = 149900) {
    const body = JSON.stringify({
      event,
      payload: {
        subscription: { entity: { id: "sub_fixture", current_end: period } },
        payment: { entity: { id: payment, amount } },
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
    // Replace only the first two renewal fixtures with actual paid Test invoice
    // terms and amounts. The subscription alias and webhook signature stay local.
    const earlier = cycles?.[0] ?? { end, payment: "pay_1", amount: 149900 };
    const later = cycles?.[1] ?? { end: end + 86400, payment: "pay_pause", amount: 149900 };
    await start(separated);
    const initial = await state();
    assert.equal(
      await deliver(
        original.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        earlier.end,
        earlier.payment,
        earlier.amount,
      ),
      400,
    );
    assert.deepEqual(await state(), initial);
    assert.equal(
      await deliver(
        separated.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        earlier.end,
        earlier.payment,
        earlier.amount,
      ),
      200,
    );
    assert.equal((await state()).commissions, 1);
    assert.equal((await state()).term, new Date(earlier.end * 1000).toISOString());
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
      return Response.json({ status: "active", current_end: earlier.end, paid_count: 1 });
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
        later.end,
        later.payment,
        later.amount,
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
    const next = later.end;
    assert.equal(
      await deliver(
        current.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        next,
        later.payment,
        later.amount,
      ),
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
      await deliver(
        current.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        next,
        later.payment,
        later.amount,
      ),
      200,
    );
    const duplicate = await state();
    if (!isDeepStrictEqual(duplicate, used))
      holds.push("Repeat delivery changed the account, term or commissions");
    else
      console.log(
        "PASS duplicate charge preserved 24 credits, 3 tours used, validity and commissions",
      );
    const lateEnd = earlier.end;
    assert.equal(
      await deliver(
        current.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        lateEnd,
        earlier.payment,
        earlier.amount,
      ),
      200,
    );
    const delayed = await state();
    if (!isDeepStrictEqual(delayed, duplicate))
      holds.push("Delayed charge changed the account, term or commissions");
    else console.log("PASS delayed charge left both term dates and account state unchanged");
    if (holds.length) {
      for (const reason of holds) console.log("HOLD", reason);
      process.exitCode = 1;
      return;
    }
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.activated", next, "pay_other"),
      200,
    );
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", null, "pay_unknown"),
      422,
    );
    const legacy = await checkout({
      action: "webhook",
      event: "subscription.charged",
      payload: { subscription: { entity: { id: "sub_fixture", current_end: earlier.end } } },
    });
    assert.ok(legacy.success);
    assert.deepEqual(await state(), used);
    console.log("PASS same-term activation, missing term and legacy webhook guards");

    if (cycles)
      console.log("PASS two paid Razorpay Test invoice periods replayed with local signatures");
    const future = Math.max(end, next) + 30 * 86400;
    const race = await Promise.all(
      ["pay_new", "pay_new", "pay_alias"].map((payment) =>
        deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", future, payment),
      ),
    );
    assert.deepEqual(race, [200, 200, 200]);
    const advanced = await state();
    assert.equal(advanced.term, new Date(future * 1000).toISOString());
    assert.equal(advanced.validity, advanced.term);
    assert.equal(advanced.credits, 24);
    assert.equal(advanced.used, 0);
    assert.equal(advanced.commissions, used.commissions + 1);
    console.log(
      "PASS concurrent new-term deliveries reset usage once and retained 4 unused extra credits",
    );
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.cancelled", future, "pay_new"),
      200,
    );
    const cancelled = await state();
    assert.equal(cancelled.status, "cancelled");
    assert.equal(
      await deliver(current.RAZORPAY_WEBHOOK_SECRET, "subscription.charged", future, "pay_new"),
      200,
    );
    assert.deepEqual(await state(), cancelled);
    assert.equal((await one("SELECT credits FROM profiles WHERE id='control'")).credits, 9);
    // Run a real local D1 transaction with an injected final-statement failure.
    const renewal = loadService("razorpay-sync", current, db, provider);
    const cycle = future + 30 * 86400;
    const params = {
      userId: "buyer",
      subscriptionId: "sub_fixture",
      planLower: "pro",
      periodEndIso: new Date(cycle * 1000).toISOString(),
      paymentId: "pay_cycle",
    };
    await run("UPDATE subscriptions SET status='active' WHERE id='s'");
    await run("UPDATE profiles SET billing_cycle_tours_used=22 WHERE id='buyer'");
    const partial = await state();
    await run(
      "CREATE TRIGGER fixture_failure BEFORE INSERT ON referral_commissions BEGIN SELECT RAISE(ABORT, 'fixture failure'); END",
    );
    await assert.rejects(renewal.applyRazorpayRenewalToD1(db, params), /fixture failure/);
    assert.deepEqual(await state(), partial);
    await run("DROP TRIGGER fixture_failure");
    const result = await renewal.applyRazorpayRenewalToD1(db, params);
    assert.equal(result.credits, 22);
    const recovered = await state();
    assert.equal(recovered.used, 0);
    assert.equal(recovered.credits, 22);
    assert.equal(recovered.commissions, partial.commissions + 1);
    assert.equal(recovered.term, params.periodEndIso);
    console.log(
      "PASS D1 rollback and retry carried 2 unused extras without reissuing spent extras",
    );
    await run(
      "UPDATE profiles SET billing_cycle_tours_used=2,trial_ends_at='2020-01-01' WHERE id='buyer'",
    );
    const matchingProvider = async () =>
      Response.json({ status: "active", current_end: cycle, paid_count: 4 });
    const repair = await loadService(
      "razorpay-sync",
      current,
      db,
      matchingProvider,
    ).syncExpiredUserSubscription(db, "buyer", true);
    assert.equal(repair.billing_cycle_tours_used, 2);
    assert.deepEqual(await state(), { ...recovered, used: 2 });
    console.log("PASS matching-term sync repaired validity without resetting usage");
    const latest = await state();
    await run(
      "INSERT INTO subscriptions(id,user_id,plan,status,razorpay_subscription_id,created_at) VALUES ('replacement','buyer','pro','active','sub_replacement',datetime('now','+1 second'))",
    );
    assert.equal(
      await deliver(
        current.RAZORPAY_WEBHOOK_SECRET,
        "subscription.charged",
        cycle + 86400,
        "pay_superseded",
      ),
      200,
    );
    assert.deepEqual(await state(), latest);
    assert.equal(
      (await one("SELECT end_date FROM subscriptions WHERE id='replacement'")).end_date,
      null,
    );
    console.log("PASS old subscription cannot overwrite replacement subscription");
    assert.equal(outbound + unexpected, 0);
    console.log("PASS cancellation status, control credits and outbound isolation");
  } finally {
    await mf.dispose();
  }
  console.log("Local checks passed. Production approval remains separate.");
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
