const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("esbuild");
const puppeteer = require("puppeteer");
const sharp = require("sharp");
const fs = require("node:fs");

// Mount the actual route. Keep all database, Maps and image traffic local.
const fixtures = `
export const createFileRoute=()=>options=>({...options,useParams:()=>({tourId:"fixture"})});
export const useNavigate=()=>()=>{}, useAuth=()=>({user:null}), getEnv=()=>"",
  AppShell=({children})=>children, TourStepsNav=()=>null, SEO=()=>null, MapToolbar=()=>null;
const map={mapInstance:{current:null},centerOnNode(){},setMode(){}};
export function usePanoramaMap(ref,options){window.selectScene=options.onNodeSelect;return map}
const photos=Array.from({length:window.count},(_,i)=>({id:String(i),order_index:i,filename:i+".jpg",
  file_url:"/api/files/"+i,thumbnail_url:i===2?null:"/thumb",heading:0,latitude:23,longitude:72}));
const data={tours:{name:"Local test",type:"google"},photos,connections:[],constellations:[],islands:[]};
export const tourStore={get(){return window.cached?{tour:data.tours,photos}:null},set(){}};
export const supabase={from(name){return {data:data[name],select(){return this},eq(){return this},order(){return this},maybeSingle(){return this}}}};
window.tiles=[];
class Panorama {
  constructor(el,opts){this.el=el;this.provider=opts.panoProvider;this.setPano(opts.pano)}
  setPano(id){
    this.id=id;
    const tile=this.provider(id).tiles.getTileUrl();
    window.tiles.push([id,tile]);
    this.el.dataset.scene=id;
    const img=new Image();img.src=tile;this.el.replaceChildren(img);
  }
  getStatus(){return this.id===window.stalled ? "UNKNOWN_ERROR" : "OK"} getPano(){return this.id} getPov(){return {heading:0,pitch:0,zoom:1}}
  addListener(){} setPov(){} setLinks(){} setVisible(){}
}
window.google={maps:{StreetViewPanorama:Panorama,Size:class{},LatLng:class{},event:{trigger(){}}}};
`;

test("connection route prioritizes active scenes and rejects late images in large tours", async (t) => {
  const bundle = await build({
    stdin: {
      contents: `import {createRoot} from "react-dom/client";
import {Route} from "./src/routes/tours.$tourId.connections";
createRoot(document.querySelector("main")).render(<Route.component/>);`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    plugins: [
      {
        name: "fixtures",
        setup(b) {
          b.onResolve(
            {
              filter:
                /^(@tanstack\/react-router|@\/(components\/(AppShell|TourStepsNav|SEO|MapToolbar)|lib\/(env|auth|tour-store)|hooks\/usePanoramaMap|integrations\/supabase\/client))$/,
            },
            () => ({ path: "fixture", namespace: "fixture" }),
          );
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: fixtures }));
        },
      },
    ],
    jsx: "automatic",
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: fs.existsSync(chrome) ? chrome : puppeteer.executablePath(),
    args: ["--js-flags=--max-old-space-size=128"],
  });
  t.after(() => browser.close());
  const jpeg = await sharp({
    create: { width: 4096, height: 2048, channels: 3, background: "teal" },
  })
    .jpeg()
    .toBuffer();
  const thumb = await sharp(jpeg).resize(360).jpeg().toBuffer();
  for (const count of [100, 500]) {
    const page = await browser.newPage();
    if (count === 500)
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const requests = [],
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setRequestInterception(true);
    let release;
    const slow = new Promise((r) => (release = r));
    page.on("request", async (req) => {
      const url = new URL(req.url());
      if (url.pathname === "/")
        return req.respond({ status: 200, contentType: "text/html", body: "<main></main>" });
      const large = url.searchParams.get("editor") === "4096-v1";
      if (url.pathname.startsWith("/api/files/") && !url.search) errors.push("original requested");
      if (large) {
        requests.push(url.pathname);
        if (url.pathname === "/api/files/0") await slow;
      }
      await req
        .respond({
          status: 200,
          headers: { "cache-control": "public, max-age=3600" },
          contentType: "image/jpeg",
          body: large ? jpeg : thumb,
        })
        .catch(() => {});
    });
    await page.goto("https://editor.test/");
    await page.evaluate((n) => {
      window.count = n;
      window.cached = n === 500;
    }, count);
    const firstRequest = page.waitForRequest(
      (req) => req.url().endsWith("/api/files/0?editor=4096-v1"),
      { timeout: 8000 },
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const wait = async (fn) => {
      try {
        await page.waitForFunction(fn, { timeout: 8000 });
      } catch (e) {
        throw Error(
          JSON.stringify({ errors, requests, tiles: await page.evaluate(() => window.tiles) }) +
            e.message,
        );
      }
    };
    await wait(() => document.querySelector('[role="status"] img')?.naturalWidth === 360);
    await firstRequest;
    assert.deepEqual(requests, ["/api/files/0"]);
    await page.evaluate(() => window.selectScene(String(window.count - 1)));
    await wait(() => window.tiles.length >= 2 && !document.querySelector('[role="status"]'));
    release();
    await page.evaluate(() =>
      Array.from(document.querySelectorAll('button[title="Align & Connect (+)"]'))
        .find((b) => b.previousElementSibling.textContent.trim() === "2")
        .click(),
    );
    await wait(() => window.tiles.length >= 3 && !document.querySelector('[role="status"]'));
    const tiles = await page.evaluate(() => window.tiles);
    assert.equal(tiles[0][0], String(count - 1));
    assert.equal(
      await page.evaluate(() => document.querySelector("[data-scene]").dataset.scene),
      String(count - 1),
    );
    assert.equal(tiles.at(-1)[0], "2", JSON.stringify(tiles));
    assert.ok(
      tiles.every(([id, url]) => url.endsWith("/" + id + "?editor=4096-v1")),
      JSON.stringify(tiles),
    );
    assert.ok(new Set(requests).size <= 4);
    await page.evaluate(async () => {
      for (const id of ["7", "8", "9", "10", "11"]) {
        window.selectScene(id);
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      }
    });
    await wait(
      () =>
        document.querySelector("[data-scene]")?.dataset.scene === "11" &&
        !document.querySelector('[role="status"]'),
    );
    assert.ok(new Set(requests).size <= 9);
    if (count === 100) {
      await page.evaluate(() => {
        window.stalled = "12";
        window.selectScene("12");
      });
      await page.waitForSelector('[role="status"] button', { timeout: 22000 });
      assert.equal(
        await page.evaluate(() => document.querySelector('[role="status"] button').textContent),
        "Retry",
      );
      await page.evaluate(() => {
        window.stalled = null;
        document.querySelector('[role="status"] button').click();
      });
      await wait(
        () =>
          document.querySelector("[data-scene]")?.dataset.scene === "12" &&
          !document.querySelector('[role="status"]'),
      );
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});
