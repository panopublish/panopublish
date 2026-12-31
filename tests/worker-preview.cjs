const { Miniflare } = require("miniflare");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { allRouteObjects } = require("../routes.config.cjs");

const root = path.resolve("dist/server");
const files = fs.readdirSync(path.join(root, "assets")).filter((file) => file.endsWith(".js"));
const options = {
  host: "127.0.0.1",
  compatibilityDate: "2025-09-24",
  compatibilityFlags: ["nodejs_compat"],
  modulesRoot: root,
  modules: ["index.js", ...files.map((file) => "assets/" + file)].map((file) => ({
    type: "ESModule",
    path: path.join(root, file),
  })),
  outboundService: () => new Response("Offline preview", { status: 503 }),
};

for (const assets of [false, true]) {
  test(assets ? "Worker with static assets" : "Worker SSR without bindings", async () => {
    const mf = new Miniflare({
      ...options,
      ...(assets
        ? {
            assets: {
              directory: path.resolve("dist/client"),
              binding: "ASSETS",
              routerConfig: { has_user_worker: true, invoke_user_worker_ahead_of_assets: true },
            },
          }
        : {}),
    });
    const request = (p) =>
      mf.dispatchFetch("https://panopublish.com" + p, {
        redirect: "manual",
        headers: { Accept: "text/html" },
      });
    try {
      if (assets) {
        const config = JSON.parse(fs.readFileSync(path.join(root, "wrangler.json"), "utf8"));
        assert.equal(config.assets.run_worker_first, true);
        assert.equal(config.assets.binding, "ASSETS");
      }
      for (const [method, target] of [
        ["GET", "panopublish.com/"],
        ["HEAD", "panopublish.com/robots.txt"],
        ["GET", "www.panopublish.com/pricing/?src=a%2Fb&x=1"],
        ["POST", "app.panopublish.com/api/example?test=1"],
      ]) {
        const res = await mf.dispatchFetch("http://" + target, { method, redirect: "manual" });
        assert.equal(res.status, 308, target);
        assert.equal(res.headers.get("location"), "https://" + target);
        await res.text();
      }
      for (const { path: route } of allRouteObjects) {
        const response = await request(route);
        assert.equal(response.status, 200, route);
        const html = await response.text();
        assert.ok(
          html.includes('rel="canonical" href="https://panopublish.com' + route + '"'),
          route,
        );
        assert.equal((html.match(/<h1\b/g) || []).length, 1, route);
      }
      const missing = await request("/preview-missing-page-123/");
      assert.equal(missing.status, 404);
      await missing.text();
      const redirect = await request("/pricing?source=preview");
      assert.ok([301, 307, 308].includes(redirect.status));
      const target = new URL(redirect.headers.get("location"), "https://panopublish.com");
      assert.equal(target.href, "https://panopublish.com/pricing/?source=preview");
      await redirect.text();
      const html = await (await request("/pricing/?source=preview")).text();
      assert.ok(html.includes('rel="canonical" href="https://panopublish.com/pricing/"'));
      if (assets) {
        for (const file of ["robots.txt", "sitemap.xml", "llms.txt"]) {
          const response = await request("/" + file);
          assert.equal(response.status, 200);
          assert.equal(await response.text(), fs.readFileSync("dist/client/" + file, "utf8"));
        }
      }
    } finally {
      await mf.dispose();
    }
  });
}
