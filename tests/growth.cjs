const test = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript");
const read = (p) => require("node:fs").readFileSync(p, "utf8");
function load(name, mocks = {}, context = {}) {
  const exports = {};
  const code = ts.transpile(read("src/lib/" + name + ".ts"), {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
  });
  require("node:vm").runInNewContext(code, {
    exports,
    require: (key) => mocks[key] ?? require(key),
    URL,
    Buffer,
    AbortSignal,
    URLSearchParams,
    ...context,
  });
  return exports;
}
function fixture() {
  const db = new (require("node:sqlite").DatabaseSync)(":memory:");
  db.exec(read("d1-schema.sql").replace(/INSERT OR IGNORE INTO authors[\s\S]*?;/i, ""));
  return db;
}
test("activation counts people once, excludes old profiles and includes today", () => {
  const db = fixture();
  db.exec(`
 INSERT INTO profiles(id,created_at) VALUES ('a',datetime('now','-1 hour')),('b',datetime('now')),('c',datetime('now','-10 days'));
 INSERT INTO tours(id,user_id,name,status) VALUES ('1','a','A','published'),('2','a','B','draft');
 INSERT INTO photos(id,user_id,tour_id,file_url,file_path) VALUES ('a','a','1','x','x'),('b','a','1','x','x');
 PRAGMA query_only=ON;`);
  const query = db.prepare(load("growth-activation.server").activationSql);
  const rows = query.all("-6 days", "-6 days");
  const sums = ["registrations", "tours", "uploads", "published"].map((k) =>
    rows.reduce((sum, r) => sum + r[k], 0),
  );
  assert.deepEqual(sums, [2, 1, 1, 1]);
  assert.equal(rows.find((r) => r.tours).minutes, 60);
  assert.ok(query.all("-0 days", "-0 days").length);
});
test("campaign parsing excludes arbitrary parameters and email addresses", () => {
  const { signupSource } = load("signup-source");
  const result = signupSource(
    "https://panopublish.com/?utm_source=mail&utm_campaign=user@example.com&code=private",
    "https://example.org/deep/path?x=secret",
    55.7,
  );
  assert.equal(result.source, "mail");
  assert.equal(result.landing, "/");
  assert.equal(result.referrer, "example.org");
  assert.equal(result.campaign, null);
  assert.equal(result.seconds, 55);
  assert.equal(
    signupSource("https://panopublish.com/a/b", "https://panopublish.com/", 0).source,
    null,
  );
});
test("reports deny non-admin sessions before any database or external request", async () => {
  const code = read("src/lib/d1-server.ts")
    .split("export const adminGrowth =")[1]
    .split("export const")[0];
  const run = require("node:vm").runInNewContext(
    ts.transpile("const run=" + code + "\nrun", { target: ts.ScriptTarget.ES2022 }),
    {
      createServerFn: () => ({ inputValidator: () => ({ handler: (f) => f }) }),
      getUserFromToken: async (t) => t,
      checkIsAdmin: (t) => t === "admin",
    },
  );
  for (const report of ["traffic", "sources", "activation"])
    await assert.rejects(run({ data: { token: "user", days: 7, report } }), /Access denied/);
  await assert.rejects(
    run({ data: { token: "admin", days: 999, report: "activation" } }),
    /Invalid range/,
  );
});
test("signup origin is opt-in, one per new account, and deleted with profile", async () => {
  const db = fixture();
  db.exec(read("growth-signup-sources.sql"));
  db.exec(
    "PRAGMA foreign_keys=ON;INSERT INTO profiles(id,created_at) VALUES ('new',datetime('now')),('old',datetime('now','-1 day'))",
  );
  const code = read("src/lib/d1-server.ts")
    .split("export const recordSignupSource =")[1]
    .split("export const")[0];
  const run = require("node:vm").runInNewContext(
    ts.transpile("const run=" + code + "\nrun", { target: ts.ScriptTarget.ES2022 }),
    {
      createServerFn: () => ({ inputValidator: () => ({ handler: (f) => f }) }),
      getUserFromToken: async (id) => ({ id }),
      getBinding: (key) =>
        key === "DB"
          ? {
              prepare: (sql) => ({
                bind: (...args) => ({ run: () => db.prepare(sql).run(...args) }),
              }),
            }
          : "true",
    },
  );
  const rows = () => db.prepare("SELECT * FROM growth_signup_sources").all();
  await run({ data: { token: "new", consent: false } });
  await run({ data: { token: "old", consent: true } });
  assert.equal(rows().length, 0);
  for (const source of ["mail", "second"])
    await run({ data: { token: "new", source, consent: true } });
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].source, "mail");
  db.exec("DELETE FROM profiles WHERE id='new'");
  assert.equal(rows().length, 0);
});
test("GA4 is optional, batches reports and reuses results without sending credentials to the UI", async () => {
  const settings = {};
  let calls = 0;
  const ga = load(
    "growth-ga.server",
    {
      "./env": { getBinding: (key) => settings[key] },
      "node:crypto": { createSign: () => ({ update: () => ({ sign: () => "fixture" }) }) },
    },
    {
      fetch: async (url, opts) => {
        calls++;
        if (url.includes("oauth2"))
          return { ok: true, json: async () => ({ access_token: "fixture-only" }) };
        if (url.includes("Funnel")) return { ok: false };
        const { requests } = JSON.parse(opts.body);
        assert.equal(requests.length, 5);
        return {
          ok: true,
          json: async () => ({
            reports: requests.map((r) => ({ metricHeaders: r.metrics, rows: [] })),
          }),
        };
      },
    },
  );
  assert.equal((await ga.traffic(7)).status, "setup");
  assert.equal(calls, 0);
  settings.GA4_PROPERTY_ID = "123";
  settings.GA4_SERVICE_ACCOUNT_JSON = "{}";
  const reports = await Promise.all([ga.traffic(7), ga.traffic(7)]);
  assert.equal(reports[0].status, "ok");
  assert.equal(reports[0].reports.length, 10);
  assert.equal(calls, 4);
  assert.equal(ga.requests(7)[0].dateRanges[0].startDate, "6daysAgo");
  assert.equal(ga.requests(7)[1].dimensionFilter.filter.stringFilter.value, "/");
  assert.doesNotMatch(JSON.stringify(reports), /fixture-only/);
  assert.throws(() =>
    ga.parseReport({ metricHeaders: [{}], rows: [{ metricValues: [{ value: "bad" }] }] }),
  );
});

test("growth panels render setup, cohorts, opt-in status and conversion rates", () => {
  const React = require("react"),
    { renderToStaticMarkup } = require("react-dom/server");
  const exports = {};
  let data;
  const mocks = {
    "@/components/ui/button": { Button: "button" },
    "@/lib/d1-server": {},
    "@tanstack/react-query": { useQuery: () => ({ data }) },
  };
  const js = ts.transpile(read("src/components/GrowthReports.tsx"), {
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
  });
  require("node:vm").runInNewContext(js, { exports, require: (key) => mocks[key] ?? require(key) });
  const render = () =>
    renderToStaticMarkup(React.createElement(exports.default, { id: "admin", token: "test" }));
  data = { kind: "traffic", status: "setup" };
  assert.match(render(), /Connect Google Analytics/);
  data = { kind: "sources", enabled: false, rows: [] };
  assert.match(render(), /attribution is off/);
  data = {
    kind: "activation",
    rows: [{ day: "2026-01-01", registrations: 8, tours: 4, uploads: 2, published: 1, minutes: 2 }],
  };
  assert.match(render(), /12.5%/);
  const reports = Array.from({ length: 10 }, () => ({ rows: [], limited: false }));
  reports[2].rows.push({ label: "example", values: [20, 15] });
  reports[5].rows.push({ label: "example", values: [3, 4] });
  data = { kind: "traffic", status: "ok", reports, funnel: [20, 10, 3] };
  assert.match(render(), /15%/);
  assert.match(render(), /Website signup funnel/);
  assert.doesNotMatch(render(), /NaN|Infinity/);
});
