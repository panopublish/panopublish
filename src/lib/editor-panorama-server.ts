interface EditorBindings {
  BUCKET: {
    get(key: string): Promise<{ body: ReadableStream; httpEtag: string } | null>;
  };
  IMAGES?: {
    input(stream: ReadableStream): {
      transform(options: { width: number; fit: "scale-down" }): {
        output(options: {
          format: "image/jpeg";
          quality: number;
        }): Promise<{ response(): Response }>;
      };
    };
  };
}

// Only the connections editor requests these fixed variants. Never write to R2.
export async function editorPanoramaResponse(
  url: URL,
  key: string,
  env: EditorBindings,
  ctx: { waitUntil(promise: Promise<unknown>): void },
) {
  const original = new URL(url);
  original.search = "";
  const fallback = () => Response.redirect(original.href, 302);
  if (!env.IMAGES) return fallback();
  const source = await env.BUCKET.get(key);
  if (!source) return new Response("File not found", { status: 404 });
  const cache = (globalThis.caches as CacheStorage & { default?: Cache })?.default;
  const cacheKey = new URL(original);
  const thumbnail = url.searchParams.get("editor") === "360-v1";
  cacheKey.searchParams.set("editor", thumbnail ? "360-v1" : "4096-v1");
  cacheKey.searchParams.set("etag", source.httpEtag);
  const hit = await cache?.match(cacheKey.href).catch(() => undefined);
  if (hit) {
    await source.body.cancel().catch(() => {});
    return hit;
  }

  try {
    const result = await env.IMAGES.input(source.body)
      .transform({ width: thumbnail ? 360 : 4096, fit: "scale-down" })
      .output({ format: "image/jpeg", quality: thumbnail ? 72 : 84 });
    const image = result.response();
    if (!image.ok || !image.body) return fallback();
    const response = new Response(image.body, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
    if (cache) ctx.waitUntil(cache.put(cacheKey.href, response.clone()).catch(() => {}));
    return response;
  } catch {
    // Unsupported images and accounts without transformations still use the normal file handler.
    return fallback();
  }
}
