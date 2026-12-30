import { createSign } from "node:crypto";
import { getBinding } from "./env";

type Row = { label: string; values: number[] };
type Report = { rows: Row[]; limited: boolean };
type Snapshot = { updated: number; reports: Report[]; funnel: number[] | null };
const cache = new Map<string, { expires: number; value: Promise<Snapshot> }>();
const base = "https://analyticsdata.googleapis.com/v1beta/properties/";
const endpoint = "https://oauth2.googleapis.com/token";
const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");

async function authorize(secret: string, signal: AbortSignal) {
  const { client_email, private_key } = JSON.parse(secret);
  const iat = Math.floor(Date.now() / 1000);
  const unsigned =
    encode({ alg: "RS256", typ: "JWT" }) +
    "." +
    encode({
      iss: client_email,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: endpoint,
      iat,
      exp: iat + 3600,
    });
  const signature = createSign("RSA-SHA256").update(unsigned).sign(private_key, "base64url");
  const res = await fetch(endpoint, {
    method: "POST",
    signal,
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: unsigned + "." + signature,
    }),
  });
  if (!res.ok) throw new Error("Analytics authentication unavailable");
  const data = (await res.json()) as { access_token: string };
  if (!data.access_token) throw new Error("Analytics authentication unavailable");
  return data.access_token;
}

export function requests(days: number) {
  const report = (dimension: string, metrics: string[], filter?: [string, string], limit = 10) => ({
    dateRanges: [{ startDate: days === 1 ? "today" : days - 1 + "daysAgo", endDate: "today" }],
    dimensions: dimension ? [{ name: dimension }] : [],
    metrics: metrics.map((name) => ({ name })),
    ...(filter
      ? {
          dimensionFilter: {
            filter: {
              fieldName: filter[0],
              stringFilter: { matchType: "EXACT", value: filter[1], caseSensitive: true },
            },
          },
        }
      : {}),
    orderBys: [{ metric: { metricName: metrics[0] }, desc: true }],
    limit,
  });
  return [
    report("", [
      "totalUsers",
      "sessions",
      "screenPageViews",
      "newUsers",
      "bounceRate",
      "userEngagementDuration",
    ]),
    report("", ["totalUsers", "screenPageViews"], ["pagePath", "/"]),
    report("sessionSourceMedium", ["sessions", "totalUsers"]),
    report("landingPage", ["sessions", "totalUsers"]),
    report("sessionCampaignName", ["sessions", "totalUsers"]),
    report("sessionSourceMedium", ["sessions", "eventCount"], ["eventName", "sign_up"], 1000),
    report("landingPage", ["sessions", "eventCount"], ["eventName", "sign_up"], 1000),
    report("sessionCampaignName", ["sessions", "eventCount"], ["eventName", "sign_up"], 1000),
    report("firstUserSourceMedium", ["totalUsers"], ["eventName", "sign_up"]),
    report("eventName", ["totalUsers", "eventCount"], undefined, 1000),
  ];
}

export function parseReport(report: any): Report {
  if (!Array.isArray(report?.metricHeaders)) throw new Error("Missing analytics report");
  const rows = (report.rows ?? []).map((row: any) => {
    const values = row.metricValues.map((m: { value: string }) => Number(m.value));
    if (values.length !== report.metricHeaders.length || !values.every(Number.isFinite))
      throw new Error("Invalid analytics metrics");
    return { label: row.dimensionValues?.[0]?.value ?? "", values };
  });
  return {
    rows,
    limited: Boolean(
      report.metadata?.subjectToThresholding ||
      report.metadata?.dataLossFromOtherRow ||
      report.metadata?.samplingMetadatas?.length ||
      report.rowCount > rows.length,
    ),
  };
}

async function signupFunnel(property: string, token: string, dateRanges: unknown) {
  const response = await fetch(
    "https://analyticsdata.googleapis.com/v1alpha/properties/" + property + ":runFunnelReport",
    {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        dateRanges,
        funnel: {
          isOpenFunnel: false,
          steps: ["page_view", "signup_click", "sign_up"].map((eventName) => ({
            name: eventName,
            filterExpression: { funnelEventFilter: { eventName } },
          })),
        },
      }),
    },
  );
  if (!response.ok) return null;
  const { funnelTable } = (await response.json()) as any;
  const index = funnelTable.metricHeaders.findIndex((h: any) => h.name === "activeUsers");
  const counts = ["page_view", "signup_click", "sign_up"].map((step) =>
    Number(
      funnelTable.rows.find((r: any) => r.dimensionValues[0].value.endsWith(step))?.metricValues[
        index
      ]?.value,
    ),
  );
  return counts.every(Number.isFinite) && counts[0] > 0 ? counts : null;
}

async function load(property: string, secret: string, days: number): Promise<Snapshot> {
  const signal = AbortSignal.timeout(15000);
  const token = await authorize(secret, signal);
  const all = requests(days);
  const funnel = signupFunnel(property, token, all[0].dateRanges).catch(() => null);
  const batches = await Promise.all(
    [0, 5].map(async (start) => {
      const response = await fetch(base + property + ":batchRunReports", {
        method: "POST",
        signal,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ requests: all.slice(start, start + 5) }),
      });
      if (!response.ok) throw new Error("Analytics reporting unavailable");
      const data = (await response.json()) as { reports: unknown[] };
      if (data.reports?.length !== 5) throw new Error("Incomplete analytics reports");
      return data.reports.map(parseReport);
    }),
  );
  const reports = batches.flat();
  reports[9].rows = reports[9].rows.filter((row) =>
    ["sign_up", "signup_click", "view_pricing"].includes(row.label),
  );
  // Never send the long tail of acquisition dimensions to the browser.
  for (let i = 2; i <= 4; i++) {
    const labels = new Set(reports[i].rows.map((row) => row.label));
    reports[i + 3].rows = reports[i + 3].rows.filter((row) => labels.has(row.label));
  }
  return { updated: Date.now(), reports, funnel: await funnel };
}

export async function traffic(days: number) {
  const property = getBinding("GA4_PROPERTY_ID");
  const secret = getBinding("GA4_SERVICE_ACCOUNT_JSON");
  if (!property || !secret) return { status: "setup" as const };
  if (!/^\d+$/.test(property)) return { status: "error" as const };
  const key = property + ":" + days;
  let item = cache.get(key);
  if (!item || item.expires <= Date.now()) {
    item = { expires: Date.now() + 900000, value: load(property, secret, days) };
    cache.set(key, item);
  }
  try {
    return { status: "ok" as const, ...(await item.value) };
  } catch {
    if (cache.get(key) === item) cache.delete(key);
    return { status: "error" as const };
  }
}
