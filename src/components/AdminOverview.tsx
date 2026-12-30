import { overviewSchema } from "@/lib/admin-overview-schema";
import { lazy, Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminOverview } from "@/lib/d1-server";
import { Button } from "@/components/ui/button";
import { RefreshCw, ArrowRight } from "lucide-react";

const GrowthReports = lazy(() => import("./GrowthReports"));
const fmt = (n: number) => n.toLocaleString("en-US");
export function AdminOverview({
  token,
  id,
  manage,
}: {
  token: string;
  id: string;
  manage: () => void;
}) {
  const [growth, setGrowth] = useState(false);
  const [days, setDays] = useState(14);
  const [live, setLive] = useState(true);
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin-overview", id],
    queryFn: async () => overviewSchema.parse(await adminOverview({ data: { token } })),
    refetchInterval: live ? 60000 : false,
    staleTime: 30000,
    gcTime: 0,
    retry: false,
    enabled: !!token && !growth,
  });
  if (growth)
    return (
      <Suspense fallback={<p role="status">Loading growth reports…</p>}>
        <GrowthReports id={id} token={token} manage={manage} back={() => setGrowth(false)} />
      </Suspense>
    );
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8 text-slate-900 bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Company overview</h1>
          <p aria-live="polite" className="text-xs text-slate-600">
            {isFetching
              ? "Updating…"
              : data
                ? "Updated " + data.stats.stamp + " UTC"
                : "No snapshot available"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />{" "}
            Live · 1 min
          </label>
          <Button variant="outline" disabled={isFetching} onClick={() => refetch()}>
            <RefreshCw className={isFetching ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button variant="outline" onClick={() => setGrowth(true)}>
            Growth &amp; traffic
          </Button>
          <Button onClick={manage}>
            Manage accounts & tools <ArrowRight />
          </Button>
        </div>
      </header>
      {isError && (
        <p role="alert" className="rounded-xl bg-amber-100 p-4">
          Refresh failed. {data ? "Showing the last successful snapshot. " : ""}Use Refresh to
          retry.
        </p>
      )}
      {!data && !isError && (
        <div
          role="status"
          aria-label="Loading overview"
          className="grid grid-cols-2 gap-4 lg:grid-cols-4"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="animate-pulse rounded-xl bg-slate-200 h-32" />
          ))}
        </div>
      )}
      {data && <Snapshot data={data} days={days} setDays={setDays} />}
    </main>
  );
}
function Snapshot({
  data,
  days,
  setDays,
}: {
  data: Awaited<ReturnType<typeof adminOverview>>;
  days: number;
  setDays: (d: number) => void;
}) {
  const { stats: s, tours: t, media: m } = data;
  const today = Date.parse(s.stamp.replace(" ", "T") + "Z");
  const series = Array.from({ length: days }, (_, i) => {
    const day = new Date(today - (days - i - 1) * 86400000).toISOString().slice(0, 10);
    return { day, n: data.trend.find((row) => row.day === day)?.n ?? 0 };
  });
  const peak = Math.max(1, ...series.map((x) => x.n));
  const cards = [
    ["Total users", fmt(s.users), "Registered profiles"],
    ["Active users", fmt(s.active), "Seen in the last 24 hours"],
    ["Online now", fmt(s.online), "Seen in the last 3 minutes"],
    ["Active subscriptions", fmt(s.subscriptions), "Active records within term"],
    ["Published tours", fmt(t.published), fmt(t.tours) + " tours in total"],
    ["Photos", fmt(m.photos), "Photo records"],
    ["Photo views", fmt(m.views), "Recorded across all photos"],
    [
      "Recorded photo size",
      m.measured ? fmt(m.bytes / 1048576) + " MiB" : "Unavailable",
      fmt(m.measured) + " of " + fmt(m.photos) + " photos with size",
    ],
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value, note], i) => (
          <div
            key={label}
            className={
              "rounded-2xl border p-4 shadow-sm " +
              (i === 0 ? "bg-sky-900 text-white" : "bg-white border-slate-200")
            }
          >
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="my-2 text-xl sm:text-2xl font-bold tracking-tight break-words">
              {value}
            </dd>
            <dd className="text-xs opacity-75">{note}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="min-w-0 rounded-2xl border bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold">
              New users · {fmt(series.reduce((a, b) => a + b.n, 0))}
            </h2>
            <select
              aria-label="Signup period"
              className="rounded-md border p-1 text-sm"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">Daily signups in UTC, including today</p>
          <div className="mt-8 flex h-40 items-end gap-1 border-b">
            {series.map(({ day, n }) => (
              <div
                key={day}
                tabIndex={0}
                aria-label={day + " · " + n + " signups"}
                title={day + " · " + n}
                className="relative group flex-1 rounded-t bg-sky-600 last:bg-teal-500"
                style={{ height: (n / peak) * 100 + "%" }}
              >
                <span
                  className={
                    "absolute bottom-full left-1/2 -translate-x-1/2 text-xs " +
                    (days > 14 ? "hidden group-hover:block group-focus:block" : "")
                  }
                >
                  {n}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-500">
            <span>{series[0].day}</span>
            <span>Today</span>
          </div>
        </section>
        <section className="rounded-2xl border bg-white p-5">
          <h2 className="font-semibold">Recently active</h2>
          <p className="mb-3 text-xs text-slate-500">Last seen · UTC</p>
          {!data.recent.length && <p>No activity recorded</p>}
          {data.recent.map(({ label, seen }, i) => (
            <div key={i} className="flex justify-between gap-2 border-t py-3 text-sm">
              <span className="truncate">{label}</span>
              <span className="shrink-0 text-slate-500">{seen.slice(5, 16)}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
