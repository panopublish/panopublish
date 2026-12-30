const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const ts = require("typescript");
const read = (path) => require("node:fs").readFileSync(path, "utf8");
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(read("d1-schema.sql").replace(/INSERT OR IGNORE INTO authors[\s\S]*?;/i, ""));
  const source = read("src/lib/d1-server.ts").split("export const adminOverview = ")[1];
  const handler = require("node:vm").runInNewContext(
    ts.transpile("const overview=" + source + "\noverview", { target: ts.ScriptTarget.ES2022 }),
    {
      createServerFn: () => ({ inputValidator: () => ({ handler: (f) => f }) }),
      getUserFromToken: async (token) => ({ token }),
      checkIsAdmin: (user) => user.token === "admin",
      getBinding: () => ({
        prepare: (sql) => db.prepare(sql),
        batch: (queries) => queries.map((q) => ({ results: q.all() })),
      }),
    },
  );
  return { db, run: (token) => handler({ data: { token } }) };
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
