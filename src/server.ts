import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { submitToIndexNow } from "./lib/indexnow";
import { applyRazorpayRenewalToD1, renewalEndIso } from "./lib/razorpay-sync";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      const host = url.hostname;
      if (
        url.protocol === "http:" &&
        ["panopublish.com", "www.panopublish.com", "app.panopublish.com"].includes(host)
      ) {
        url.protocol = "https:";
        url.port = "";
        return Response.redirect(url.href, 308);
      }

      // Preserve asset-first responses after checking the scheme, including prerendered pages.
      const assets = (env as { ASSETS?: { fetch(req: Request): Promise<Response> } })?.ASSETS;
      if (assets && (request.method === "GET" || request.method === "HEAD")) {
        const asset = await assets.fetch(request);
        if (asset.status !== 404) return asset;
        await asset.body?.cancel();
      }

      // Expose Cloudflare environment bindings to process.env for SSR compatibility
      if (env && typeof env === "object") {
        globalThis.process = globalThis.process || {};
        globalThis.process.env = globalThis.process.env || {};
        Object.assign(globalThis.process.env, env);
        (globalThis as any).cloudflareEnv = env;
      }

      // Handle app subdomain specific routing/redirection
      if (host === "app.panopublish.com") {
        // Serve a strict robots.txt for the app subdomain
        if (url.pathname === "/robots.txt") {
          return new Response("User-agent: *\nDisallow: /", {
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }

        // List of routes that are allowed on the app subdomain
        const appPrefixes = [
          "/dashboard",
          "/admin",
          "/login",
          "/signup",
          "/reset-password",
          "/settings",
          "/billing",
          "/auth",
          "/api",
          "/tours",
          "/clients",
          "/assets",
        ];

        const isAppRoute = appPrefixes.some(
          (prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + "/"),
        );

        if (!isAppRoute) {
          // If accessing the root '/' of the app subdomain, redirect to login
          if (url.pathname === "/") {
            return new Response(null, {
              status: 302,
              headers: { Location: `${url.origin}/login` },
            });
          }
          // Redirect all other public pages (blog, pricing, contact, etc.) to the main domain
          return new Response(null, {
            status: 301,
            headers: { Location: `https://panopublish.com${url.pathname}${url.search}` },
          });
        }
      }

      // Enforce permanent 301 trailing slash redirect for all web pages (GET requests)
      // Excludes: root '/', static files with extensions (.css, .js, .png, etc.), /api/, and /auth/
      if (
        request.method === "GET" &&
        !url.pathname.endsWith("/") &&
        !url.pathname.startsWith("/api/") &&
        !url.pathname.startsWith("/auth/") &&
        !/\.[a-zA-Z0-9]+$/.test(url.pathname)
      ) {
        url.pathname = `${url.pathname}/`;
        return new Response(null, {
          status: 301,
          headers: {
            Location: url.toString(),
            "Cache-Control": "public, max-age=86400",
          },
        });
      }

      // Intercept file downloads from R2
      if (url.pathname.startsWith("/api/files/")) {
        if (request.method === "OPTIONS") {
          return new Response(null, {
            status: 204,
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
              "Access-Control-Allow-Headers": "*",
            },
          });
        }

        const bucket = (env as any).BUCKET;
        if (!bucket) {
          return new Response("Cloudflare R2 Bucket binding 'BUCKET' is missing", { status: 500 });
        }
        const filePath = decodeURIComponent(url.pathname.substring("/api/files/".length));
        const object = await bucket.get(filePath);
        if (!object) {
          return new Response("File not found", { status: 404 });
        }
        const clientEtag = request.headers.get("if-none-match");
        if (
          clientEtag &&
          object.httpEtag &&
          (clientEtag === object.httpEtag ||
            clientEtag === `"${object.httpEtag}"` ||
            clientEtag === `W/"${object.httpEtag}"`)
        ) {
          return new Response(null, {
            status: 304,
            headers: {
              etag: object.httpEtag,
              "cache-control": "public, max-age=31536000, immutable",
              "CDN-Cache-Control": "public, max-age=31536000, immutable",
              "Access-Control-Allow-Origin": "*",
            },
          });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("etag", object.httpEtag);
        headers.set("cache-control", "public, max-age=31536000, immutable");
        headers.set("CDN-Cache-Control", "public, max-age=31536000, immutable");
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");

        if (
          !headers.get("content-type") ||
          headers.get("content-type") === "application/octet-stream"
        ) {
          const lower = filePath.toLowerCase();
          if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            headers.set("content-type", "image/jpeg");
          } else if (lower.endsWith(".png")) {
            headers.set("content-type", "image/png");
          } else if (lower.endsWith(".webp")) {
            headers.set("content-type", "image/webp");
          }
        }
        return new Response(object.body, { headers });
      }

      // Intercept file uploads to R2
      if (url.pathname === "/api/upload" && request.method === "POST") {
        const bucket = (env as any).BUCKET;
        if (!bucket) {
          return new Response("Cloudflare R2 Bucket binding 'BUCKET' is missing", { status: 500 });
        }
        const filePath = url.searchParams.get("path");
        if (!filePath) {
          return new Response("Missing path search parameter", { status: 400 });
        }
        // Save the raw request body directly to R2
        await bucket.put(filePath, request.body);
        return new Response(JSON.stringify({ success: true, path: filePath }), {
          headers: { "content-type": "application/json" },
        });
      }

      // Intercept file removal from R2
      if (url.pathname === "/api/remove" && request.method === "POST") {
        const bucket = (env as any).BUCKET;
        if (!bucket) {
          return new Response("Cloudflare R2 Bucket binding 'BUCKET' is missing", { status: 500 });
        }
        const body = (await request.json().catch(() => ({}))) as {
          paths?: string[];
          prefix?: string;
        };
        const { paths, prefix } = body;

        let deletedCount = 0;

        if (Array.isArray(paths) && paths.length > 0) {
          await Promise.all(paths.filter(Boolean).map((p) => bucket.delete(p)));
          deletedCount += paths.length;
        }

        if (prefix && typeof prefix === "string" && prefix.trim().length > 0) {
          let truncated = true;
          let cursor: string | undefined = undefined;
          while (truncated) {
            const list: any = await bucket.list({ prefix: prefix.trim(), cursor });
            if (list?.objects && list.objects.length > 0) {
              await Promise.all(list.objects.map((obj: any) => bucket.delete(obj.key)));
              deletedCount += list.objects.length;
            }
            truncated = list?.truncated ?? false;
            cursor = list?.cursor;
          }
        }

        return new Response(JSON.stringify({ success: true, deleted: deletedCount }), {
          headers: { "content-type": "application/json" },
        });
      }

      // Razorpay HTTP Webhook Endpoint (updates Cloudflare D1 directly on subscription renewals/cancellations)
      if (url.pathname === "/api/razorpay/webhook" && request.method === "POST") {
        const db = (env as any).DB;
        const webhookSecret =
          (env as any)?.RAZORPAY_WEBHOOK_SECRET ||
          (env as any)?.RAZORPAY_KEY_SECRET ||
          process.env.RAZORPAY_WEBHOOK_SECRET ||
          process.env.RAZORPAY_KEY_SECRET ||
          "";

        const rawBody = await request.text();
        const sigHeader = request.headers.get("x-razorpay-signature") || "";

        if (webhookSecret && sigHeader) {
          const encoder = new TextEncoder();
          const cryptoKey = await crypto.subtle.importKey(
            "raw",
            encoder.encode(webhookSecret),
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"],
          );
          const sigBuf = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(rawBody));
          const expectedSig = Array.from(new Uint8Array(sigBuf))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");

          if (expectedSig !== sigHeader) {
            return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
              status: 400,
              headers: { "content-type": "application/json" },
            });
          }
        } else if (!sigHeader) {
          return new Response(JSON.stringify({ error: "Missing signature" }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }

        const webhookPayload: any = JSON.parse(rawBody || "{}");
        const event = webhookPayload.event;
        const subEntity = webhookPayload.payload?.subscription?.entity;
        const subscriptionId = subEntity?.id;

        if (db && subscriptionId) {
          const subRow: any = await db
            .prepare(
              "SELECT user_id, plan, amount_inr FROM subscriptions WHERE razorpay_subscription_id = ? ORDER BY julianday(created_at) DESC, rowid DESC LIMIT 1",
            )
            .bind(subscriptionId)
            .first();

          if (subRow?.user_id) {
            if (event === "subscription.charged" || event === "subscription.activated") {
              const planLower = (subRow.plan || "pro").toLowerCase();
              const periodEndIso = renewalEndIso(subEntity.current_end);
              if (!periodEndIso) return new Response("Missing subscription term", { status: 422 });
              const paymentEntity = webhookPayload.payload?.payment?.entity;
              const paymentId =
                paymentEntity?.id ||
                `${subscriptionId}_cycle_${subEntity.paid_count || subEntity.current_end}`;
              const amountInr = paymentEntity?.amount
                ? Math.round(Number(paymentEntity.amount) / 100)
                : subRow.amount_inr || 499;

              await applyRazorpayRenewalToD1(db, {
                userId: subRow.user_id,
                subscriptionId,
                planLower,
                periodEndIso,
                paymentId,
                amountInr,
              });
            } else if (event === "subscription.cancelled" || event === "subscription.halted") {
              await db
                .prepare(
                  "UPDATE subscriptions SET status = 'cancelled' WHERE razorpay_subscription_id = ?",
                )
                .bind(subscriptionId)
                .run();
              if (event === "subscription.halted") {
                await db
                  .prepare("UPDATE profiles SET plan = 'trial' WHERE id = ?")
                  .bind(subRow.user_id)
                  .run();
              }
            }
          }
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      // Server-side IndexNow submission endpoint
      if (url.pathname === "/api/indexnow" && request.method === "POST") {
        const authHeader = request.headers.get("Authorization") || "";
        const expectedSecret =
          (env as any)?.JWT_SECRET ||
          (env as any)?.INDEXNOW_API_KEY ||
          process.env.INDEXNOW_API_KEY;
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

        if (!token || token !== expectedSecret) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          urls?: string[];
          dryRun?: boolean;
        };
        const urls = Array.isArray(body.urls) ? body.urls : [];
        const result = await submitToIndexNow(urls, { dryRun: body.dryRun });

        return new Response(JSON.stringify(result), {
          status: result.success ? 200 : 502,
          headers: { "content-type": "application/json" },
        });
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);

      // Inject Cache-Control headers for static assets
      const pathname = url.pathname;
      if (normalized.status === 200 || normalized.status === 304) {
        const headers = new Headers(normalized.headers);

        if (pathname.startsWith("/assets/")) {
          // Vite fingerprinted assets (hashed filename) — safe to cache for 1 year immutably
          headers.set("cache-control", "public, max-age=31536000, immutable");
        } else if (/\.(png|jpg|jpeg|webp|avif|svg|ico|gif|woff2|woff|ttf|otf)$/.test(pathname)) {
          // Public static images and fonts — 24h cache + stale-while-revalidate
          headers.set("cache-control", "public, max-age=86400, stale-while-revalidate=604800");
        } else if (/\.(js|css|mjs)$/.test(pathname) && !pathname.startsWith("/assets/")) {
          // Non-fingerprinted JS/CSS — short cache + revalidate
          headers.set("cache-control", "public, max-age=3600, stale-while-revalidate=86400");
        }

        // Safe Security Headers
        headers.set("x-content-type-options", "nosniff");
        headers.set("x-frame-options", "SAMEORIGIN");
        headers.set("referrer-policy", "strict-origin-when-cross-origin");
        headers.set("permissions-policy", "camera=(self), microphone=(), geolocation=(self)");
        headers.set("strict-transport-security", "max-age=31536000; includeSubDomains; preload");

        return new Response(normalized.body, {
          status: normalized.status,
          statusText: normalized.statusText,
          headers,
        });
      }

      return normalized;
    } catch (error) {
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
