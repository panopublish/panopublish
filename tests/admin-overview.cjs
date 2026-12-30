const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const ts = require("typescript");
const read = (path) => require("node:fs").readFileSync(path, "utf8");
function fixture(name = "adminOverview") {
  const db = new DatabaseSync(":memory:");
  db.exec(read("d1-schema.sql").replace(/INSERT OR IGNORE INTO authors[\s\S]*?;/i, ""));
  const source = read("src/lib/d1-server.ts")
    .split("export const " + name + " = ")[1]
    .split("export const ")[0];
  const handler = require("node:vm").runInNewContext(
    ts.transpile("const overview=" + source + "\noverview", { target: ts.ScriptTarget.ES2022 }),
    {
      createServerFn: () => ({ inputValidator: () => ({ handler: (f) => f }) }),
      getUserFromToken: async (token) => ({ token }),
      checkIsAdmin: (user) => user.token === "admin",
      getBinding: () => ({
        prepare: (sql) => ({ all: () => ({ results: db.prepare(sql).all() }) }),
        batch: (queries) => queries.map((q) => q.all()),
      }),
    },
  );
  return { db, run: (token, counts = false) => handler({ data: { token, counts } }) };
}
test("overview rejects non-admin sessions and handles empty data", async () => {
  const { run } = fixture();
  await assert.rejects(run("user"), /Access denied/);
  await assert.rejects(run(""), /Access denied/);
  assert.equal((await run("admin")).stats.users, 0);
});
test("overview counts current terms, activity, publication and partial sizes", async () => {
  const { db, run } = fixture();
  db.exec(`
 INSERT INTO profiles(id,last_seen_at) VALUES ('a',datetime('now')),('b',datetime('now','-2 days'));
 INSERT INTO subscriptions(id,user_id,plan,end_date) VALUES ('s','a','pro',datetime('now','+1 day')),('expired','a','pro',datetime('now','-1 day'));
 INSERT INTO tours(id,user_id,name,status) VALUES ('t','a','T','draft'),('u','a','U','published'),('v','a','V','draft');
 INSERT INTO photos(id,user_id,tour_id,file_url,file_path,streetview_status,size_bytes,view_count)
 VALUES ('p','a','t','x','x','PUBLISHED',1024,7),('q','a','v','y','y',NULL,NULL,2);`);
  const { stats, tours, media, trend, recent } = await run("admin");
  assert.deepEqual([stats.users, stats.active, stats.online, stats.subscriptions], [2, 1, 1, 1]);
  assert.deepEqual(
    [tours.tours, tours.published, media.bytes, media.measured, media.views],
    [3, 2, 1024, 1, 9],
  );
  assert.equal(
    trend.reduce((n, row) => n + row.n, 0),
    2,
  );
  assert.equal(recent.length, 2);
});

test("overview renders valid results and keeps management available on bad responses", async () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const load = (file, mocks = {}) => {
    const exports = {};
    const code = ts.transpile(read(file), {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    });
    require("node:vm").runInNewContext(code, {
      exports,
      require: (key) => mocks[key] ?? require(key),
    });
    return exports;
  };
  const schema = load("src/lib/admin-overview-schema.ts");
  let response = await fixture().run("admin");
  let query,
    result = {};
  const { AdminOverview } = load("src/components/AdminOverview.tsx", {
    "@/lib/admin-overview-schema": schema,
    "@/lib/d1-server": { adminOverview: async () => response },
    "@/components/ui/button": { Button: "button" },
    "@tanstack/react-query": {
      useQuery: (options) => {
        query = options.queryFn;
        return result;
      },
    },
  });
  const render = () =>
    renderToStaticMarkup(React.createElement(AdminOverview, { id: "admin", token: "admin" }));
  assert.match(render(), /Loading overview/);
  result = { data: await query() };
  assert.match(render(), /Total users/);
  response.stats.stamp = "invalid";
  await assert.rejects(query);
  response = {};
  await assert.rejects(query);
  result = { isError: true };
  assert.match(render(), /Refresh failed/);
  assert.match(render(), /Manage accounts &amp; tools/);
});

test("console reads accounts without reconciliation or media rows, then aggregates tours", async () => {
  const { db, run } = fixture("adminConsoleData");
  await assert.rejects(run("user"), /Access denied/);
  await assert.rejects(run("user", true), /Access denied/);
  db.exec(`
    INSERT INTO profiles(id,credits) VALUES ('a',42);
    INSERT INTO tours(id,user_id,name,status) VALUES ('t','a','T','draft'),('u','a','U','published'),('v','a','V','draft');
    WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<10000)
    INSERT INTO photos(id,user_id,tour_id,file_url,file_path,streetview_status)
    SELECT i,'a','t','x','x','PUBLISHED' FROM n;
    INSERT INTO google_tokens(id,user_id,access_token,google_email) VALUES ('g','a','fixture','admin@example.org');
    PRAGMA query_only=ON;
  `);
  const data = await run("admin");
  assert.equal(data.profiles[0].credits, 42);
  assert.deepEqual(Object.keys(data.accounts[0]), ["user_id", "google_email"]);
  assert.ok(JSON.stringify(data).length < 2000);
  const { rows } = await run("admin", true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].total, 3);
  assert.equal(rows[0].published, 2);
});
