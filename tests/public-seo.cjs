// Run after npm run build with node --test tests/public-seo.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { load } = require("cheerio");
const { allRouteObjects } = require("../routes.config.cjs");
const origin = "https://panopublish.com";
const read = (path) => readFileSync("dist/client/" + path, "utf8");
const routes = new Set(allRouteObjects.map((route) => route.path));

test("crawler exclusions and canonical discovery list", () => {
  const robots = read("robots.txt");
  assert.deepEqual(robots.match(/^User-agent:.*/gm), ["User-agent: *"]);
  for (const path of [
    "admin",
    "dashboard",
    "api/",
    "billing",
    "tours",
    "auth/",
    "clients",
    "settings",
  ]) {
    assert.ok(robots.split(/\r?\n/).includes("Disallow: /" + path));
  }
  assert.ok(robots.includes("Sitemap: " + origin + "/sitemap.xml"));
  const xml = load(read("sitemap.xml"), { xmlMode: true });
  const urls = xml("urlset > url > loc")
    .toArray()
    .map((el) => xml(el).text());
  const expected = [...routes].filter((p) => !["/login/", "/signup/"].includes(p));
  assert.deepEqual(urls.sort(), expected.map((p) => origin + p).sort());
  for (const p of expected)
    assert.doesNotMatch(
      p,
      /^\/(admin|auth|api|dashboard|billing|tours|clients|settings|reset-password)(\/|$)/,
    );
});

test("public SSR metadata, structured data and link targets", () => {
  for (const path of routes) {
    const $ = load(read(path.slice(1) + "index.html"));
    for (const selector of [
      "head title",
      "head meta[name=description]",
      "head link[rel=canonical]",
      "head meta[name=robots]",
      "head meta[property='og:title']",
      "h1",
    ]) {
      assert.equal($(selector).length, 1, path + " " + selector);
    }
    assert.ok(
      $("title").text().trim() && $("meta[name=description]").attr("content")?.trim(),
      path,
    );
    assert.equal($("link[rel=canonical]").attr("href"), origin + path);
    assert.equal(
      $("meta[name=robots]").attr("content").includes("noindex"),
      path === "/login/",
      path,
    );
    assert.ok(!$("body").text().includes("[VERIFY]"), path);
    for (const image of $('img[src^="/"]').toArray()) {
      const src = new URL($(image).attr("src"), origin);
      assert.ok(
        require("node:fs").existsSync("dist/client" + src.pathname),
        path + " " + src.pathname,
      );
    }
    const schemas = $("script[type='application/ld+json']")
      .toArray()
      .map((el) => JSON.parse($(el).html()));
    for (const entity of schemas) {
      assert.ok(!entity.aggregateRating, path + " requires evidence for review markup");
      if (entity["@type"] === "BlogPosting") {
        assert.equal(entity.mainEntityOfPage["@id"], origin + path);
        for (const date of [entity.datePublished, entity.dateModified].filter(Boolean)) {
          assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
          assert.ok($('time[datetime="' + date + '"]').length, path);
        }
        if (entity.author.name === "PanoPublish Team")
          assert.equal(entity.author["@type"], "Organization");
      }
    }
    const faq = schemas.filter((s) => s["@type"] === "FAQPage");
    assert.ok(faq.length <= 1, path);
    if (path === "/" || path === "/faq/") {
      assert.equal(faq.length, 1);
      const body = $("body").clone();
      body.find("script").remove();
      const text = body.text().replace(/\s+/g, " ");
      for (const q of faq[0].mainEntity)
        assert.ok(text.includes(q.name.replace(/\s+/g, " ")), q.name);
    }
    for (const a of $("a[href]").toArray()) {
      const u = new URL($(a).attr("href"), origin + path);
      if (u.origin === origin && !/\.[a-z0-9]+$/i.test(u.pathname)) {
        assert.ok(routes.has(u.pathname.replace(/\/?$/, "/")), path + " -> " + u.pathname);
      }
    }
  }
});
