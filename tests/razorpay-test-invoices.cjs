const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readCycles } = require("../scripts/razorpay-test-invoices.cjs");
const config = {
  RAZORPAY_TEST_KEY_ID: "rzp_test_fixture",
  RAZORPAY_TEST_KEY_SECRET: "dummy",
  RAZORPAY_TEST_SUBSCRIPTION_ID: "sub_fixture",
};
const invoice = {
  subscription_id: "sub_fixture",
  payment_id: "pay_A",
  currency: "INR",
  amount_paid: 149900,
  status: "paid",
  billing_end: 1700000000,
};
test("provider adapter refuses Live, missing and unscoped inputs before networking", async () => {
  let calls = 0;
  for (const patch of [
    { RAZORPAY_TEST_KEY_ID: "rzp_live_fixture" },
    { RAZORPAY_TEST_KEY_SECRET: "" },
    { RAZORPAY_TEST_SUBSCRIPTION_ID: "" },
    { RAZORPAY_TEST_SUBSCRIPTION_ID: "sub_fixture&other" },
  ]) {
    await assert.rejects(
      readCycles({ ...config, ...patch }, () => {
        calls++;
      }),
    );
  }
  assert.equal(calls, 0);
});
test("provider adapter accepts only two distinct paid terms from the named Test subscription", async () => {
  const later = { ...invoice, billing_end: 1702600000, payment_id: "pay_B" };
  const partial = [
    invoice,
    { ...later, status: "issued" },
    { ...later, subscription_id: "sub_other" },
    { ...later, billing_end: invoice.billing_end },
  ];
  const respond = (items) => async (url, options) => {
    assert.equal(url.origin, "https://api.razorpay.com");
    assert.equal(url.pathname, "/v1/invoices");
    assert.equal(url.searchParams.get("subscription_id"), "sub_fixture");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    return Response.json({ items });
  };
  await assert.rejects(readCycles(config, respond(partial)), /distinct paid/);
  assert.deepEqual(await readCycles(config, respond([later, ...partial])), [
    { end: invoice.billing_end, payment: "pay_A", amount: 149900 },
    { end: later.billing_end, payment: "pay_B", amount: 149900 },
  ]);
});
