const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const { Miniflare } = require("miniflare");
const sharp = require("sharp");
const { editorImageUrl, loadEditorImage } = require("../src/lib/editor-panorama.ts");

test("existing and new local files use one variant, legacy and signed URLs are preserved", () => {
  const host = "https://example.org";
  const file = "/api/files/owner%2Fphoto.jpg";
  for (const url of [file, host + file]) {
    assert.equal(editorImageUrl(url, host), host + file + "?editor=4096-v1");
  }
  for (const url of ["https://old.example.org" + file, file + "?signature=123", "blob:test", ""]) {
    assert.equal(editorImageUrl(url, host), url);
  }
});

test("stalls and errors get two retries, cancelled scene callbacks cannot complete", async (t) => {
  const images = [],
    results = [];
  t.mock.timers.enable({ apis: ["setTimeout"] });
  global.Image = class {
    constructor() {
      images.push(this);
    }
    removeAttribute() {
      this.src = "";
    }
  };
  t.after(() => delete global.Image);
  const cancel = loadEditorImage("old", "low", (ok) => results.push(ok));
  const late = images[0].onload;
  cancel();
  late();
  assert.equal(images[0].src, "");
  loadEditorImage("current", "high", (ok) => results.push(ok));
  assert.equal(images[1].fetchPriority, "high");
  t.mock.timers.tick(20000);
  t.mock.timers.tick(600);
  images[2].onerror();
  t.mock.timers.tick(1200);
  images[3].onerror();
  assert.deepEqual(results, [false]);
  loadEditorImage("retry", "high", (ok) => results.push(ok));
  images[4].onload();
  assert.deepEqual(results, [false, true]);
});

test("unavailable resizing redirects to the unmodified original", async () => {
  const { editorPanoramaResponse } = require("../src/lib/editor-panorama-server.ts");
  const url = new URL("https://example.org/api/files/dir%2Fscene.jpg?editor=4096-v1");
  const env = { BUCKET: { get: async () => ({ body: new ReadableStream(), httpEtag: "1" }) } };
  for (const IMAGES of [
    undefined,
    {
      input() {
        throw Error("unavailable");
      },
    },
  ]) {
    const response = await editorPanoramaResponse(url, "dir/scene.jpg", { ...env, IMAGES }, {});
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "https://example.org/api/files/dir%2Fscene.jpg");
  }
});

test("local Worker transforms an 8K original, reuses variant and respects deletion", async (t) => {
  const script = buildSync({
    stdin: {
      contents: `
      import {editorPanoramaResponse} from "./src/lib/editor-panorama-server";
      export default { fetch(req, env, ctx) {
        return editorPanoramaResponse(new URL(req.url), "scene.jpg", env, ctx);
      }};
    `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: "esm",
  }).outputFiles[0].text;
  const mf = new Miniflare({
    modules: true,
    script,
    r2Buckets: ["BUCKET"],
    images: { binding: "IMAGES" },
    compatibilityDate: "2025-09-24",
  });
  t.after(() => mf.dispose());
  const bucket = await mf.getR2Bucket("BUCKET");
  const input = await sharp({
    create: { width: 8000, height: 4000, channels: 3, background: "teal" },
  })
    .jpeg()
    .toBuffer();
  await bucket.put("scene.jpg", input);
  const get = () =>
    mf.dispatchFetch("https://example.org/api/files/scene.jpg?editor=4096-v1", {
      redirect: "manual",
    });
  for (let i = 0; i < 2; i++) {
    const r = await get();
    assert.equal(r.status, 200);
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    assert.deepEqual([meta.width, meta.height], [4096, 2048]);
  }
  const thumb = await mf.dispatchFetch("https://example.org/api/files/scene.jpg?editor=360-v1");
  const small = await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();
  assert.deepEqual([small.width, small.height], [360, 180]);
  assert.ok(input.equals(Buffer.from(await (await bucket.get("scene.jpg")).arrayBuffer())));
  // Replacing a source under the same key must invalidate the edge variant.
  const larger = await sharp({
    create: { width: 12000, height: 6000, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  await bucket.put("scene.jpg", larger);
  const replacement = await get();
  if (replacement.status === 302) {
    assert.equal(replacement.headers.get("Location"), "https://example.org/api/files/scene.jpg");
    t.diagnostic("12K source exceeded local transformation limits and used original fallback");
  } else {
    assert.equal(replacement.status, 200);
    const changed = sharp(Buffer.from(await replacement.arrayBuffer()));
    assert.equal((await changed.metadata()).width, 4096);
    assert.ok((await changed.resize(1, 1).raw().toBuffer())[0] > 240);
    t.diagnostic("12K source resized and superseded the cached 8K source");
  }
  assert.ok(larger.equals(Buffer.from(await (await bucket.get("scene.jpg")).arrayBuffer())));
  await bucket.delete("scene.jpg");
  assert.equal((await get()).status, 404);
});
