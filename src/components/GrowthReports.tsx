import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminGrowth } from "@/lib/d1-server";
import { Button } from "@/components/ui/button";

type Result = Awaited<ReturnType<typeof adminGrowth>>;
type GA = Extract<Result, { kind: "traffic"; status: "ok" }>;
const num = (n?: number) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const pct = (n: number, d: number) => (d ? num((n * 100) / d) + "%" : "—");
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm min-w-0";
function Metrics({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className={card}>
          <dt className="text-xs font-medium text-slate-600">{label}</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-sky-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Traffic({ reports: r, funnel }: GA) {
  const totals = r[0].rows[0]?.values ?? [];
  const home = r[1].rows[0]?.values ?? [];
  const users = (event: string) => num(r[9].rows.find((row) => row.label === event)?.values[0]);
  const [group, setGroup] = useState(2);
  const sessions = r[group].rows;
  const success = r[group + 3];
  return (
    <>
      <Metrics
        items={[
          ["Visitors", num(totals[0])],
          ["Homepage visitors", num(home[0])],
          ["Homepage views", num(home[1])],
          ["New visitors", num(totals[3])],
          ["Sessions", num(totals[1])],
          ["Page views", num(totals[2])],
          ["Bounce rate", totals.length ? pct(totals[4], 1) : "—"],
          ["Engaged seconds / session", totals[1] ? num(totals[5] / totals[1]) : "—"],
        ]}
      />
      <section className={card}>
        <div className="flex flex-wrap justify-between gap-3">
          <h2 className="font-semibold">Top acquisition channels</h2>
          <select
            className="rounded-lg border p-2 text-sm"
            aria-label="Group sessions by"
            value={group}
            onChange={(e) => setGroup(+e.target.value)}
          >
            <option value={2}>Source / medium</option>
            <option value={3}>Landing page</option>
            <option value={4}>Campaign</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="mt-4 w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-slate-500">
              <tr>
                {["Top 10", "Sessions", "Visitors", "Signups", "Session conversion"].map((h, i) => (
                  <th className={i ? "p-2" : "text-left"} key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.map(({ label, values: [visits, people] }) => {
                const hit = success.rows.find((row) => row.label === label)?.values;
                const known =
                  !!hit || (!success.limited && !!r[9].rows.find((row) => row.label === "sign_up"));
                return (
                  <tr key={label} className="border-t">
                    <th scope="row" className="max-w-64 break-words py-3 text-left font-medium">
                      {label || "Unknown"}
                      <div
                        className="mt-1 h-1 rounded bg-sky-500"
                        style={{ width: pct(visits, sessions[0].values[0]) }}
                      />
                    </th>
                    <td>{num(visits)}</td>
                    <td>{num(people)}</td>
                    <td>{known ? num(hit?.[1] ?? 0) : "—"}</td>
                    <td>{known ? pct(hit?.[0] ?? 0, visits) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!sessions.length && <p className="py-4">No sessions reported.</p>}
        <p className="mt-4 text-xs text-slate-500">
          Conversion is the share of sessions with a recorded signup. Signups count events. Visitor
          counts can overlap across rows.
        </p>
      </section>
      {funnel && (
        <section className={card}>
          <h2 className="font-semibold">Website signup funnel</h2>
          <p className="text-xs text-slate-500">
            GA4 active users completing these steps in order. Direct signup visits can skip the
            click.
          </p>
          {funnel.map((n, i) => (
            <div className="mt-4" key={i}>
              <div className="flex justify-between text-sm">
                <span>{["Viewed a page", "Clicked signup", "Completed signup"][i]}</span>
                <span>
                  {num(n)}{" "}
                  {i > 0 &&
                    " · " +
                      pct(n, funnel[i - 1]) +
                      " advanced · " +
                      num(funnel[i - 1] - n) +
                      " dropped off"}
                </span>
              </div>
              <div className="mt-2 h-2 rounded bg-teal-600" style={{ width: pct(n, funnel[0]) }} />
            </div>
          ))}
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="font-semibold">Signup journey</h2>
          <p className="mb-3 text-xs text-slate-500">Distinct visitors per action, in any order</p>
          {["Viewed pricing", "Clicked signup", "Completed signup"].map((label, i) => (
            <div key={label} className="flex justify-between border-t py-3 text-sm">
              {label}
              <strong>{users(["view_pricing", "signup_click", "sign_up"][i])}</strong>
            </div>
          ))}
        </section>
        <section className={card}>
          <h2 className="font-semibold">First source of signup visitors</h2>
          {r[8].rows.map((row) => (
            <div className="flex justify-between gap-2 border-b py-2 text-sm" key={row.label}>
              <span className="break-all">{row.label || "Unknown"}</span>
              <strong>{num(row.values[0])}</strong>
            </div>
          ))}
          {!r[8].rows.length && <p className="mt-3 text-sm">No signup sources reported.</p>}
        </section>
      </div>
      <p className="text-xs text-slate-600">
        GA4 property time zone · Includes today. New events only appear after tracking starts and
        Google processes them. A dash means no reported value.{" "}
        {r.some((x) => x.limited) && "Google limited, sampled or truncated some results."}
      </p>
    </>
  );
}

function Activation({ rows }: Extract<Result, { kind: "activation" }>) {
  const stages = ["registrations", "tours", "uploads", "published"] as const;
  const totals = stages.map((key) => rows.reduce((n, row) => n + row[key], 0));
  if (!totals[0]) return <p className={card}>No profiles created in this period.</p>;
  return (
    <>
      <Metrics
        items={[
          ["New profiles", num(totals[0])],
          ["Created a tour", pct(totals[1], totals[0])],
          ["Uploaded a photo", pct(totals[2], totals[0])],
          ["Reached publication", pct(totals[3], totals[0])],
        ]}
      />
      <section className={card}>
        <h2 className="font-semibold">From registration to publication</h2>
        <p className="mb-5 text-sm text-slate-500">
          Profiles created during the selected period · Milestones reached so far
        </p>
        {totals.map((value, i) => (
          <div key={i} className="mb-5">
            <div className="flex justify-between gap-2 text-sm">
              <strong>
                {
                  ["Registered profile", "Created a tour", "Uploaded a photo", "Published a tour"][
                    i
                  ]
                }
              </strong>
              <span>
                {num(value)} · {pct(value, totals[0])}
              </span>
            </div>
            <div className="my-2 h-3 rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-700"
                style={{ width: pct(value, totals[0]) }}
              />
            </div>
            {i > 0 && (
              <p className="text-xs text-slate-500">
                {num(totals[i - 1] - value)} haven’t reached this step · {pct(value, totals[i - 1])}{" "}
                advanced
              </p>
            )}
          </div>
        ))}
        <p className="text-xs text-slate-600">
          Based on retained records, including admin-created profiles. Publication requires an
          upload and a tour marked published or previously published. Deleted data can reduce
          counts.
        </p>
      </section>
      <section className={card}>
        <h2 className="font-semibold">Daily signup cohorts</h2>
        <div className="overflow-auto max-h-96">
          <table className="mt-4 w-full text-right text-sm tabular-nums">
            <thead>
              <tr>
                {[
                  "Joined (UTC)",
                  "Profiles",
                  "Tours started¹",
                  "Uploaded¹",
                  "Published¹",
                  "Avg. min to first tour",
                ].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((row) => (
                <tr key={row.day} className="border-t">
                  <td className="whitespace-nowrap py-3">{row.day}</td>
                  {stages.map((key) => (
                    <td key={key}>{num(row[key])}</td>
                  ))}
                  <td>{num(row.minutes ?? undefined)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          ¹ Counts profiles reaching each milestone. Time uses the earliest retained tour.
        </p>
      </section>
    </>
  );
}

export default function GrowthReports({
  token,
  id,
  back,
  manage,
}: {
  token: string;
  id: string;
  back: () => void;
  manage: () => void;
}) {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<"traffic" | "activation" | "sources">("activation");
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["growth", id, report, days],
    queryFn: () => adminGrowth({ data: { token, days, report } }),
    staleTime: report === "traffic" ? 900000 : 60000,
    gcTime: report === "sources" ? 0 : 900000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <main className="mx-auto max-w-6xl space-y-5 bg-slate-50 p-4 text-slate-900 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={back}>
          ← Overview
        </Button>
        <Button onClick={manage}>Manage accounts &amp; tools</Button>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Growth &amp; conversions</h1>
        <select
          aria-label="Reporting period"
          className="rounded-lg border bg-white p-2"
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          {[1, 7, 14, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "Today" : "Last " + n + " days"}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["activation", "traffic", "sources"] as const).map((key) => (
          <Button
            key={key}
            aria-pressed={report === key}
            variant={report === key ? "default" : "outline"}
            onClick={() => setReport(key)}
          >
            {key === "traffic"
              ? "Traffic & sources"
              : key === "sources"
                ? "Signup origins"
                : "Activation funnel"}
          </Button>
        ))}
        {data && "updated" in data && (
          <span className="text-xs text-slate-500">
            Fetched {new Date(data.updated).toLocaleString()}
          </span>
        )}
      </div>
      {isFetching && (
        <p role="status" className={card}>
          Loading report…
        </p>
      )}
      {(isError || (data?.kind === "traffic" && data.status === "error")) && (
        <div role="alert" className={card}>
          Report unavailable.{" "}
          {report === "traffic" && "Check Google Analytics access and property settings. "}
          <Button variant="outline" disabled={isFetching} onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}
      {data?.kind === "sources" && (
        <section className={card}>
          <h2 className="font-semibold">Opt-in signup origins</h2>
          <p className="my-3 text-sm text-slate-600">
            {!data.enabled
              ? "Account attribution is off. Enable the optional signup source table and consent setting first."
              : !data.rows.length
                ? "No opt-in records in this period."
                : "Latest 100 opt-ins · Current document only, not lifetime attribution. Campaign values are self-reported."}
          </p>
          {data.rows.length > 0 && (
            <div className="overflow-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr>
                    {[
                      "Account",
                      "Registered (UTC)",
                      "Source",
                      "Medium",
                      "Campaign",
                      "Landing",
                      "Referrer",
                      "Seconds to signup",
                    ].map((h) => (
                      <th key={h} className="p-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, i) => (
                    <tr key={i} className="border-t">
                      {[
                        row.email,
                        row.created_at,
                        row.source,
                        row.medium,
                        row.campaign,
                        row.landing,
                        row.referrer,
                        row.elapsed_seconds,
                      ].map((v, j) => (
                        <td className="p-2" key={j}>
                          {v ?? "Unknown"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {data?.kind === "activation" && <Activation {...data} />}
      {data?.kind === "traffic" &&
        (data.status === "ok" ? (
          <Traffic {...data} />
        ) : data.status === "setup" ? (
          <section className={card}>
            <h2 className="font-semibold">Connect Google Analytics</h2>
            <p className="mt-2">
              Enable the Analytics Data API, grant the service account Viewer access and configure
              GA4_PROPERTY_ID and GA4_SERVICE_ACCOUNT_JSON on the Worker.
            </p>
          </section>
        ) : null)}
    </main>
  );
}
