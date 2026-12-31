// Only the explicitly requested provider run reads the isolated test file.
// No environment fallback, redirect, provider write, or raw response logging.
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

function credentialFile() {
  const file = path.resolve(__dirname, "../.dev.vars.razorpay-test");
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile())
    throw Error("Dedicated Razorpay Test file unavailable");
  return parseEnv(fs.readFileSync(file, "utf8"));
}

async function readCycles(config, request = fetch) {
  const {
    RAZORPAY_TEST_KEY_ID: id,
    RAZORPAY_TEST_KEY_SECRET: secret,
    RAZORPAY_TEST_SUBSCRIPTION_ID: subscription,
  } = config;
  if (!/^rzp_test_[A-Za-z0-9]+$/.test(id || "") || !secret || /\s/.test(secret))
    throw Error("Dedicated Test credentials required");
  if (!/^sub_[A-Za-z0-9]+$/.test(subscription || ""))
    throw Error("Synthetic Test subscription ID required");
  const url = new URL("https://api.razorpay.com/v1/invoices");
  url.searchParams.set("subscription_id", subscription);
  url.searchParams.set("count", "100");
  const reply = await request(url, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { Authorization: "Basic " + Buffer.from(id + ":" + secret).toString("base64") },
  });
  if (!reply.ok) throw Error("Test invoice lookup failed (HTTP " + reply.status + ")");
  const { items } = await reply.json();
  if (!Array.isArray(items)) throw Error("Missing invoice list");
  const paid = items
    .filter(
      (x) =>
        x.subscription_id === subscription &&
        x.status === "paid" &&
        x.currency === "INR" &&
        /^pay_[a-zA-Z0-9]+$/.test(x.payment_id) &&
        Number.isSafeInteger(x.amount_paid) &&
        x.amount_paid > 0 &&
        Number.isSafeInteger(x.billing_end) &&
        x.billing_end > 0,
    )
    .sort((a, b) => b.billing_end - a.billing_end);
  const latest = paid[0];
  const prior = paid.find(
    (x) => x.billing_end < latest.billing_end && x.payment_id !== latest.payment_id,
  );
  if (!prior) throw Error("Two distinct paid INR test cycles required");
  return [prior, latest].map((x) => ({
    end: x.billing_end,
    payment: x.payment_id,
    amount: x.amount_paid,
  }));
}
module.exports = { readCycles, credentialFile };
