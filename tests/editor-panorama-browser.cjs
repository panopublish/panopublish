const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("puppeteer");
const sharp = require("sharp");
const fs = require("node:fs");

test("editor shows thumbnail, waits for active viewer, recovers and reuses images", async (t) => {
  const script = buildSync({
    stdin: {
      contents: `
      import React from "react";
      import {createRoot} from "react-dom/client";
      import {EditorPanoramaLoad, useEditorPanorama} from "./src/components/EditorPanoramaLoad";
      function App() {
        const [id, setId] = React.useState("first");
        window.selectScene = setId;
        const photo = id => ({id, file_url: "/api/files/"+id, thumbnail_url: "/thumb"});
        const viewer = React.useRef({getStatus: () => window.statusCode, getPano: () => window.activeId});
        const other = React.useRef({getStatus: () => "OK", getPano: () => "other"});
        const main = useEditorPanorama(photo(id), viewer, true, "high");
        const side = useEditorPanorama(photo("other"), other, main.phase === "ready", "low");
        return <div data-main={main.phase} data-side={side.phase}>
          <EditorPanoramaLoad load={main}/><EditorPanoramaLoad load={side}/>
        </div>;
      }
      createRoot(document.querySelector("main")).render(<App/>);
    `,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    jsx: "automatic",
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  }).outputFiles[0].text;
  const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: fs.existsSync(chrome) ? chrome : puppeteer.executablePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  const jpeg = await sharp({ create: { width: 64, height: 32, channels: 3, background: "red" } })
    .jpeg()
    .toBuffer();
  await page.setRequestInterception(true);
  let broken = true;
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname === "/")
      return req.respond({ status: 200, contentType: "text/html", body: "<main></main>" });
    if (u.pathname.startsWith("/api/")) requests.push(u.pathname + u.search);
    if (broken && u.pathname.endsWith("/other")) return req.respond({ status: 503 });
    return req.respond({
      status: 200,
      headers: { "cache-control": "public, max-age=3600" },
      contentType: "image/jpeg",
      body: jpeg,
    });
  });
  await page.goto("https://editor.test/");
  await page.addScriptTag({ content: script });
  const wait = (selector) => page.waitForSelector(selector, { timeout: 8000 });
  await wait('[data-main="decoded"] img');
  assert.deepEqual(requests, ["/api/files/first?editor=4096-v1"]);
  await page.evaluate(() => {
    window.activeId = "first";
    window.statusCode = "OK";
  });
  await wait('[data-main="ready"][data-side="error"] button');
  assert.equal(requests.length, 4);
  broken = false;
  await page.click("button");
  await wait('[data-main="ready"][data-side="ready"]');
  await page.evaluate(() => window.selectScene("second"));
  await wait('[data-main="decoded"]');
  await page.evaluate(() => {
    window.activeId = "second";
  });
  await wait('[data-main="ready"][data-side="ready"]');
  await page.evaluate(() => {
    window.activeId = "first";
    window.selectScene("first");
  });
  await wait('[data-main="ready"][data-side="ready"]');
  assert.equal(requests.filter((x) => x.includes("first")).length, 1);
});
