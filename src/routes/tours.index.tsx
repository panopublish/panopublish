import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/lib/auth";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, Search, Trash2, Pencil, Share2, ListFilter, Map, Lock, ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useStreetViewStatus, Photo as StatusPhoto } from "@/hooks/useStreetViewStatus";
import { LazyThumbnail } from "@/components/LazyThumbnail";

import { SEO } from "@/components/SEO";

export const Route = createFileRoute("/tours/")({
  head: () => ({
    meta: [{ title: "Tours — PanoPublish" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: ToursPage,
});

type Tour = {
  id: string;
  name: string;
  status: any;
  type: string;
  created_at: string;
  updated_at?: string;
  cid?: string | null;
  google_place_id?: string | null;
  storage_cleared?: boolean | number | null;
  first_published_photo_url?: string | null;
  client?: { name: string } | null;
};

function ToursPage() {
  const { user } = useAuth();
  const [tours, setTours] = useState<Tour[] | null>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("created_desc");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<{
    plan: string;
    billing_cycle_tours_used: number;
    credits?: number;
    trial_ends_at?: string | null;
    created_at?: string;
  } | null>(null);

  const load = async () => {
    if (!user) return;
    const cacheKey = `pp_tours_cache_${user.id}`;
    let hasCached = false;

    if (typeof window !== "undefined" && tours === null) {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const cached = JSON.parse(raw);
          if (cached && Array.isArray(cached.tours)) {
            setTours(cached.tours);
            if (cached.profile) setProfile(cached.profile);
            if (Array.isArray(cached.photos)) setPhotos(cached.photos);
            if (Array.isArray(cached.connections)) setConnections(cached.connections);
            if (cached.accessToken) setAccessToken(cached.accessToken);
            setLoading(false);
            hasCached = true;
          }
        }
      } catch (_) {}
    }

    if (tours === null && !hasCached) {
      setLoading(true);
    }
    try {
      const [tourRes, profRes] = await Promise.all([
        supabase
          .from("tours")
          .select("id,name,status,type,created_at,cid,google_place_id,storage_cleared,first_published_photo_url,client:clients(name)")
          .eq("user_id", user.id),
        supabase
          .from("profiles")
          .select("plan, billing_cycle_tours_used, credits, trial_ends_at, created_at")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

      if (tourRes.error) throw tourRes.error;
      const tList = (tourRes.data as any[]) ?? [];
      const publishedCount = tList.filter((t) => t.status === "published").length;

      if (profRes.data) {
        const isPaid = profRes.data.plan && profRes.data.plan !== "trial";
        const cycleStartMs = isPaid
          ? profRes.data.trial_ends_at
            ? new Date(profRes.data.trial_ends_at).getTime() - 30 * 86400000
            : Date.now() - 30 * 86400000
          : 0;

        // Count only tours that were published during this active billing cycle
        const currentCyclePublished = isPaid
          ? tList.filter(
              (t) =>
                t.status === "published" &&
                new Date(t.updated_at || t.created_at).getTime() >= cycleStartMs,
            ).length
          : publishedCount;

        if (profRes.data.plan === "trial" && (profRes.data.billing_cycle_tours_used ?? 0) < publishedCount) {
          supabase
            .from("profiles")
            .update({ billing_cycle_tours_used: publishedCount })
            .eq("id", user.id);
          profRes.data.billing_cycle_tours_used = publishedCount;
        } else if (isPaid && (profRes.data.billing_cycle_tours_used ?? 0) > currentCyclePublished) {
          // Self-heal: ensure tours published during trial or past cycles do not falsely consume current paid plan credits
          supabase
            .from("profiles")
            .update({ billing_cycle_tours_used: currentCyclePublished })
            .eq("id", user.id);
          profRes.data.billing_cycle_tours_used = currentCyclePublished;
        }
        setProfile(profRes.data);
      }

      setTours(tList);
      if (typeof window !== "undefined") {
        tList.forEach((t) => {
          if (t.id && t.type) {
            try {
              sessionStorage.setItem(`tour_type_${t.id}`, t.type);
            } catch (_) {}
          }
        });
      }

      if (tList.length > 0) {
        const ids = tList.map((t) => t.id);

        const [photoRes, connRes, tokenRes] = await Promise.all([
          supabase
            .from("photos")
            .select("id,tour_id,thumbnail_url,streetview_status,streetview_photo_id,streetview_share_link")
            .in("tour_id", ids),
          supabase.from("connections").select("tour_id").in("tour_id", ids),
          supabase.functions
            .invoke("google-oauth", {
              body: { action: "get_valid_token", user_id: user.id },
            })
            .catch((e: any) => ({ data: null, error: e })),
        ]);

        const loadedPhotos = photoRes.data ?? [];
        setPhotos(loadedPhotos);

        // Deduplicate connection rows into a compact list of tour IDs that have connections
        const uniqueConnectedTourIds = Array.from(
          new Set((connRes.data ?? []).map((c: any) => c.tour_id))
        );
        setConnections(uniqueConnectedTourIds.map((tour_id) => ({ tour_id })));

        if (tokenRes?.data?.access_token) {
          setAccessToken(tokenRes.data.access_token);
        }

        // Self-healing check: Sync tour status based on photos (Google Street View tours only)
        let hasChanges = false;
        const tourUpdates: Promise<any>[] = [];
        for (const t of tList) {
          if (t.type === "custom" || t.storage_cleared) continue; // Skip custom and cleared tours
          const tPhotos = loadedPhotos.filter((p: any) => p.tour_id === t.id);
          if (tPhotos.length > 0) {
            const allSubmitted = tPhotos.every(
              (p: any) => p.streetview_status === "PUBLISHED" || p.streetview_status === "PROCESSING",
            );
            const anyFailed = tPhotos.some((p: any) => p.streetview_status === "FAILED");

            let newStatus = t.status;
            if (allSubmitted) {
              newStatus = "published";
            } else if (anyFailed) {
              newStatus = "rejected";
            }

            if (newStatus !== t.status) {
              t.status = newStatus;
              hasChanges = true;
              tourUpdates.push(
                supabase.from("tours").update({ status: newStatus }).eq("id", t.id)
              );
            }
          }
        }
        if (tourUpdates.length > 0) {
          await Promise.all(tourUpdates);
        }
        if (hasChanges) {
          setTours([...tList]);
        }

        if (typeof window !== "undefined") {
          try {
            sessionStorage.setItem(
              cacheKey,
              JSON.stringify({
                tours: tList,
                profile: profRes.data ?? null,
                photos: loadedPhotos,
                connections: uniqueConnectedTourIds.map((tour_id) => ({ tour_id })),
                accessToken: tokenRes?.data?.access_token ?? null,
              }),
            );
          } catch (_) {}
        }
      } else if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({
              tours: [],
              profile: profRes.data ?? null,
              photos: [],
              connections: [],
              accessToken: null,
            }),
          );
        } catch (_) {}
      }
    } catch (e: any) {
      console.error(e);
      toast.error("Error loading tours: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useStreetViewStatus(photos as StatusPhoto[], accessToken, load);

  useEffect(() => {
    load();
  }, [user]);

  const handleDelete = async (id: string, name: string) => {
    const confirmed = window.confirm(
      `Are you absolutely sure you want to permanently delete the virtual tour "${name}"? This action cannot be undone and will delete all associated photos and connections.`,
    );
    if (!confirmed) return;

    const tid = toast.loading("Checking published status and preparing deletion...");
    try {
      // 1. Fetch all associated photo records to get explicit file paths and streetview_photo_ids
      const { data: photoRecords } = await supabase
        .from("photos")
        .select("file_path, streetview_photo_id")
        .eq("tour_id", id);

      const filePaths = ((photoRecords || []) as { file_path?: string }[])
        .map((p) => p.file_path)
        .filter(Boolean) as string[];

      const publishedPhotoIds = ((photoRecords || []) as { streetview_photo_id?: string }[])
        .map((p) => p.streetview_photo_id)
        .filter((pid): pid is string => !!pid && typeof pid === "string" && pid.trim().length > 0);

      const targetTour = (tours ?? []).find((t) => t.id === id);

      // 2. If tour has published scenes on Google Maps, delete them from Google Maps first
      if (publishedPhotoIds.length > 0) {
        toast.loading(`Deleting ${publishedPhotoIds.length} scene(s) from Google Maps...`, { id: tid });
        try {
          const { data: tokenData } = await supabase.functions.invoke("google-oauth", {
            body: { action: "get_valid_token", user_id: user?.id },
          });
          const googleToken = tokenData?.access_token;
          if (googleToken) {
            const { data: delResult, error: delError } = await supabase.functions.invoke(
              "streetview-publish",
              {
                body: {
                  action: "batch_delete_photos",
                  access_token: googleToken,
                  photo_ids: publishedPhotoIds,
                },
              },
            );
            if (delError || (delResult && !delResult.success && delResult.deleted_count === 0)) {
              console.warn("Google Street View deletion warning:", delError || delResult?.errors);
            }
          } else {
            const proceed = window.confirm(
              `Notice: This tour has ${publishedPhotoIds.length} scene(s) published on Google Maps, but your Google account is not connected. If you continue, the tour will be deleted from Pano Publish, but the photos may remain on Google Maps. Continue deletion anyway?`,
            );
            if (!proceed) {
              toast.dismiss(tid);
              return;
            }
          }
        } catch (gErr) {
          console.error("Error deleting photos from Google Street View:", gErr);
        }
      } else if (targetTour?.google_place_id && targetTour.status === "published") {
        // Fallback: If DB photos didn't have photo IDs but tour is marked published, check Google Maps by place_id
        try {
          const { data: tokenData } = await supabase.functions.invoke("google-oauth", {
            body: { action: "get_valid_token", user_id: user?.id },
          });
          if (tokenData?.access_token) {
            await supabase.functions.invoke("streetview-publish", {
              body: {
                action: "find_and_delete_place_photos",
                access_token: tokenData.access_token,
                place_id: targetTour.google_place_id,
              },
            });
          }
        } catch (_) {}
      }

      toast.loading("Removing tour files and clearing database...", { id: tid });

      // 3. Remove files and purge the entire tour prefix from Cloudflare R2 storage
      const prefix = user?.id ? `${user.id}/${id}/` : undefined;
      await (supabase.storage.from("tour-photos") as any).remove({
        paths: filePaths,
        prefix,
      });

      // 4. Delete tour from database (cascades to photos, islands, and connections)
      const { error } = await supabase.from("tours").delete().eq("id", id);
      if (error) throw error;

      // Decrement / re-sync billing_cycle_tours_used if a published tour is deleted
      const deletedTour = targetTour;
      if (deletedTour?.status === "published") {
        const newUsed = Math.max(0, (profile?.billing_cycle_tours_used ?? 1) - 1);
        await supabase
          .from("profiles")
          .update({ billing_cycle_tours_used: newUsed })
          .eq("id", user?.id);
        setProfile((prev) => (prev ? { ...prev, billing_cycle_tours_used: newUsed } : prev));
      }

      toast.success("Tour deleted and removed from Google Maps & storage!", { id: tid });
      load();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to delete tour: " + err.message, { id: tid });
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  // Local matching for Title or CID
  const filteredTours = (tours ?? []).filter((t) => {
    const titleMatch = t.name?.toLowerCase().includes(search.toLowerCase()) ?? false;
    const cidMatch = t.cid?.toLowerCase().includes(search.toLowerCase()) ?? false;
    return titleMatch || cidMatch;
  });

  // Local sorting logic
  const sortedTours = [...filteredTours].sort((a, b) => {
    if (sortBy === "created_desc") {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
    if (sortBy === "created_asc") {
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    }
    if (sortBy === "title_asc") {
      return (a.name ?? "").localeCompare(b.name ?? "");
    }
    if (sortBy === "title_desc") {
      return (b.name ?? "").localeCompare(a.name ?? "");
    }
    return 0;
  });

  const isAdmin = user?.email === "vista360gtp@gmail.com" || user?.email === "er.prashantyadav37@gmail.com";
  const planLimits: Record<string, number> = {
    trial: 1,
    basic: 5,
    pro: 20,
    agency: 50,
  };
  const isTrialUser = (profile?.plan ?? "trial") === "trial";
  const isTrialExpired =
    isTrialUser &&
    ((profile?.trial_ends_at && new Date(profile.trial_ends_at).getTime() < Date.now()) ||
      (profile?.created_at && Date.now() - new Date(profile.created_at).getTime() > 7 * 86400000));
  const isPaidPlanExpired =
    !isTrialUser &&
    !!profile?.trial_ends_at &&
    new Date(profile.trial_ends_at).getTime() < Date.now();
  const isPlanExpired = isTrialExpired || isPaidPlanExpired;

  const totalLimit = isAdmin ? 9999 : isPlanExpired ? 0 : (planLimits[profile?.plan ?? "trial"] ?? 1);
  const totalAllowance = isPlanExpired ? 0 : Math.max(profile?.credits ?? 0, totalLimit);
  const cycleUsed = profile?.billing_cycle_tours_used ?? 0;
  const remainingCredits = isAdmin ? 9999 : Math.max(0, totalAllowance - cycleUsed);
  const hasCredits = isAdmin || remainingCredits > 0;

  return (
    <AppShell
      title="Tours"
      breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Tours" }]}
    >
      <SEO title="Tours" description="View and manage your virtual tours." noIndex={true} />
      <div className="flex flex-col gap-6 max-w-6xl mx-auto pb-12">
        {/* Header Block */}
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-2">
            <span className="text-gray-500 font-bold bg-gray-100 px-3 py-1 rounded-full text-xs border">
              Tours Found ({sortedTours.length})
            </span>
            <span className="text-blue-700 font-bold bg-blue-50 px-3 py-1 rounded-full text-xs border border-blue-100">
              {isAdmin ? "Credits: 9999 (Unlimited)" : `Credits: ${remainingCredits} remaining`}
            </span>
          </div>
          {hasCredits ? (
            <Link to="/tours/new/">
              <Button className="bg-[#0277bd] hover:bg-[#01579b] text-white font-bold gap-1 shadow">
                <Plus className="h-4 w-4" /> Create Tour
              </Button>
            </Link>
          ) : (
            <Link to="/settings/" search={{ tab: "billing" } as any}>
              <Button
                variant="outline"
                className="bg-slate-100 text-slate-400 border-slate-300 font-bold gap-1.5 cursor-pointer hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"
                title="0 credits remaining. Upgrade your subscription to create more tours."
              >
                <Lock className="h-3.5 w-3.5" /> 0 Credits • Upgrade to Paid Plan
              </Button>
            </Link>
          )}
        </div>

        {/* Search & Sort Panel */}
        <div className="bg-slate-50 border p-4 rounded-xl flex flex-wrap gap-4 items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 border rounded-lg shadow-sm">
            <span className="text-xs font-black text-gray-400 flex items-center gap-1 uppercase tracking-wider">
              <ListFilter className="h-3.5 w-3.5" /> Sort
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="text-xs bg-transparent font-extrabold text-gray-700 outline-none cursor-pointer border-0 p-0 pr-6 focus:ring-0"
            >
              <option value="created_desc">Created On | DESC</option>
              <option value="created_asc">Created On | ASC</option>
              <option value="title_asc">Title | A-Z</option>
              <option value="title_desc">Title | Z-A</option>
            </select>
          </div>

          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search all of your tours by CID or Title"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-xs bg-white outline-none focus:ring-1 focus:ring-[#0277bd]/50 focus:border-[#0277bd] transition-all font-medium shadow-sm"
            />
          </div>
        </div>

        {/* Tours Content List */}
        {tours === null || loading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl border" />
            ))}
          </div>
        ) : sortedTours.length === 0 ? (
          <div className="bg-white border rounded-2xl p-12 text-center flex flex-col items-center justify-center shadow-xs">
            <Map className="h-12 w-12 text-gray-300 mb-3" />
            <h3 className="text-base font-bold text-gray-600">No tours match your criteria</h3>
            <p className="text-xs text-gray-400 max-w-sm mt-1">
              Try refining your search terms or create a new tour to get started.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border shadow-sm divide-y divide-gray-100">
            {sortedTours.map((t) => {
              const firstPhoto = photos.find((p) => p.tour_id === t.id);
              const thumbUrl = (firstPhoto as any)?.thumbnail_url || null;
              const hasConnections = connections.some((c) => c.tour_id === t.id);
              const tourPhotos = photos.filter((p) => p.tour_id === t.id);
              const isCleared = Boolean(t.storage_cleared);
              const isPublished =
                t.status === "published" ||
                (tourPhotos.length > 0 &&
                  tourPhotos.every((p) => p.streetview_status === "PUBLISHED"));

              const clearedHoverNote =
                "This tour is deleted from PanoPublish database but it is available on google street view and can be viewed on this business profile";

              // Find first published image URL
              const firstPublishedPhoto =
                tourPhotos.find(
                  (p) =>
                    p.streetview_status === "PUBLISHED" &&
                    (p.streetview_share_link || p.streetview_photo_id),
                ) ||
                tourPhotos.find((p) => p.streetview_share_link || p.streetview_photo_id);

              const firstPublishedImageUrl =
                t.first_published_photo_url ||
                firstPublishedPhoto?.streetview_share_link ||
                (firstPublishedPhoto?.streetview_photo_id
                  ? `https://www.google.com/maps/@?api=1&map_action=pano&pano=${firstPublishedPhoto.streetview_photo_id}`
                  : null);

              // Give link to first published image from now on; fallback to CID/place search if unavailable
              const mapsUrl =
                firstPublishedImageUrl ||
                (t.cid
                  ? `https://www.google.com/maps?cid=${t.cid}`
                  : t.google_place_id
                  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.name)}&query_place_id=${t.google_place_id}`
                  : null);

              return (
                <div
                  key={t.id}
                  className={`p-4 flex flex-col sm:flex-row gap-4 items-center justify-between transition-colors ${
                    isCleared
                      ? "bg-slate-50/80 border-l-4 border-l-slate-400 opacity-80"
                      : "hover:bg-slate-50/50"
                  }`}
                  title={isCleared ? clearedHoverNote : undefined}
                >
                  {/* Thumbnail */}
                  <div className="w-36 h-20 rounded-lg overflow-hidden border bg-gray-50 flex-shrink-0 relative group shadow-sm">
                    {isCleared ? (
                      <div
                        className="w-full h-full bg-slate-200/90 flex flex-col items-center justify-center p-2 text-center select-none"
                        title={clearedHoverNote}
                      >
                        <Map className="h-5 w-5 text-slate-400 mb-1" />
                        <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider">
                          Street View Only
                        </span>
                      </div>
                    ) : thumbUrl ? (
                      <LazyThumbnail
                        src={thumbUrl}
                        alt={t.name || "Tour preview"}
                        aspectRatio="w-full h-full"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        fallbackIcon={<Map className="h-6 w-6 text-[#0277bd]/30" />}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0277bd]/10 to-[#8bc34a]/10 flex items-center justify-center">
                        <Map className="h-6 w-6 text-[#0277bd]/20" />
                      </div>
                    )}
                  </div>

                  {/* Tour Meta and Buttons */}
                  <div className="flex-1 min-w-0 pr-2 text-center sm:text-left">
                    {isCleared ? (
                      <h3
                        className="font-bold text-slate-600 text-sm truncate cursor-not-allowed select-none"
                        title={clearedHoverNote}
                      >
                        {t.name}
                      </h3>
                    ) : (
                      <h3 className="font-bold text-[#0277bd] text-sm truncate hover:underline">
                        <Link to="/tours/$tourId/" params={{ tourId: t.id }}>
                          {t.name}
                        </Link>
                      </h3>
                    )}

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1">
                      <p className="text-[11px] text-gray-500 flex items-center gap-1 font-medium">
                        CID:{" "}
                        <code className="bg-gray-100 border border-gray-200 px-1 py-0.2 rounded text-[10px] text-gray-700 font-mono">
                          {t.cid || "—"}
                        </code>
                      </p>

                      {isCleared && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 border border-amber-200 text-amber-800 cursor-help"
                          title={clearedHoverNote}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                          Database Cleared • Live on Street View
                        </span>
                      )}
                    </div>

                    {/* Buttons Row */}
                    <div className="flex items-center justify-center sm:justify-start gap-2.5 mt-3">
                      {isCleared ? (
                        <>
                          <Button
                            disabled
                            className="bg-slate-200 text-slate-400 border border-slate-300 font-bold h-8 px-4 text-xs rounded cursor-not-allowed shadow-none gap-1"
                            title={clearedHoverNote}
                          >
                            <Lock className="h-3.5 w-3.5" /> Database Cleared
                          </Button>

                          {mapsUrl && (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={
                                firstPublishedImageUrl
                                  ? "View first published 360 photo on Google Street View"
                                  : "View this business profile and published Street View photos on Google Maps"
                              }
                            >
                              <Button className="bg-[#0277bd] hover:bg-[#01579b] text-white font-bold h-8 px-3 text-xs rounded gap-1 transition-transform active:scale-95 shadow-sm">
                                <ExternalLink className="h-3.5 w-3.5" /> View on Google Maps
                              </Button>
                            </a>
                          )}
                        </>
                      ) : (
                        <>
                          <Link to="/tours/$tourId/" params={{ tourId: t.id }}>
                            <Button className="bg-[#f05a28] hover:bg-[#d94e1f] text-white font-bold h-8 px-4 text-xs rounded gap-1 transition-transform active:scale-95 shadow-sm">
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </Button>
                          </Link>

                          {t.type !== "custom" &&
                            (hasConnections ? (
                              <a
                                href={`/tours/${t.id}/connections?preview=true`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <Button className="bg-[#0277bd] hover:bg-[#01579b] text-white font-bold h-8 px-4 text-xs rounded gap-1 transition-transform active:scale-95 shadow-sm">
                                  <Share2 className="h-3.5 w-3.5" /> Share Preview
                                </Button>
                              </a>
                            ) : (
                              <Button
                                disabled
                                className="bg-gray-200 text-gray-400 border border-gray-300/40 font-bold h-8 px-4 text-xs rounded cursor-not-allowed gap-1 shadow-none"
                                title="Add connections in the map editor first to enable preview"
                              >
                                <Share2 className="h-3.5 w-3.5" /> Share Preview
                              </Button>
                            ))}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Dates Row */}
                  <div className="text-[11px] text-gray-500 space-y-1 font-semibold pr-6 min-w-[130px] border-l pl-4 hidden md:block">
                    <div className="flex justify-between gap-2">
                      <span>Created:</span>
                      <span className="font-bold text-gray-700">{formatDate(t.created_at)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Updated:</span>
                      <span className="font-bold text-gray-700">
                        {formatDate(t.updated_at || t.created_at)}
                      </span>
                    </div>
                  </div>

                  {/* Status Indicator & Deletion */}
                  <div className="flex items-center gap-6">
                    <div
                      className={`h-4.5 w-4.5 rounded-full shadow border-2 border-white ${
                        isCleared
                          ? "bg-[#8bc34a] ring-2 ring-amber-400"
                          : isPublished
                          ? "bg-[#8bc34a] shadow-[0_0_8px_#8bc34a]"
                          : "bg-[#f44336] shadow-[0_0_8px_#f44336]"
                      }`}
                      title={
                        isCleared
                          ? "Live on Google Street View (PanoPublish image storage cleared)"
                          : isPublished
                          ? "Published on Google Maps"
                          : "Unpublished / Draft"
                      }
                    />

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(t.id, t.name)}
                      className="text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors h-9 w-9"
                      title="Delete Tour Permanently"
                    >
                      <Trash2 className="h-5 w-5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
