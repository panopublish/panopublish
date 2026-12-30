import { useCallback, useEffect, useState, type RefObject } from "react";
import { editorImageUrl, editorThumbnail, loadEditorImage } from "@/lib/editor-panorama";

type Photo = { id: string; file_url: string; thumbnail_url?: string | null };
type Phase = "loading" | "decoded" | "ready" | "error";

export function useEditorPanorama(
  photo: Photo | null | undefined,
  viewer: RefObject<any>,
  enabled: boolean,
  priority: "high" | "low",
  custom = false,
  original = false,
) {
  const [retry, setRetry] = useState(0);
  const id = photo?.id;
  const source = photo?.file_url || "";
  const url = !source || original ? source : editorImageUrl(source);
  const key = JSON.stringify([id, url, retry, enabled]);
  const [result, setResult] = useState<{ key: string; phase: Phase }>();
  const phase = result?.key === key ? result.phase : "loading";
  const decoded = phase === "decoded" || phase === "ready";
  const complete = useCallback(
    (ok: boolean) => {
      setResult((prev) =>
        prev?.key === key && prev.phase === "decoded"
          ? { key, phase: ok ? "ready" : "error" }
          : prev,
      );
    },
    [key],
  );

  useEffect(() => {
    if (!id || !enabled) return;
    setResult({ key, phase: url ? "loading" : "error" });
    if (!url) return;
    return loadEditorImage(url, priority, (ok) => {
      setResult({ key, phase: ok ? "decoded" : "error" });
    });
  }, [key, enabled, id, url, priority]);

  useEffect(() => {
    if (phase !== "decoded") return;
    // Google exposes panorama status, not a tile-painted event. Require both
    // successful image decoding and the correct panorama before revealing it.
    const timeout = setTimeout(() => complete(false), 15000);
    const poll = custom
      ? undefined
      : setInterval(() => {
          const sv = viewer.current;
          if (sv?.getPano?.() === id && sv.getStatus?.() === "OK") complete(true);
        }, 100);
    return () => {
      clearTimeout(timeout);
      clearInterval(poll);
    };
  }, [phase, complete, custom, viewer, id]);

  return {
    photo,
    phase,
    decoded,
    complete,
    url,
    retry: () => setRetry((n) => n + 1),
  };
}

export function EditorPanoramaLoad({ load }: { load: ReturnType<typeof useEditorPanorama> }) {
  if (!load.photo || load.phase === "ready") return null;
  const thumbnail = editorThumbnail(load.photo);
  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-950 text-white"
      role="status"
    >
      {thumbnail && thumbnail !== load.photo.file_url && (
        <img
          src={thumbnail}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
      )}
      {load.phase === "error" ? (
        <div className="relative text-center text-sm">
          <p>Couldn’t load this panorama.</p>
          <button
            type="button"
            onClick={load.retry}
            className="mt-2 rounded bg-white px-4 py-1 font-semibold text-slate-900"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <span className="relative h-7 w-7 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          <span className="relative text-xs font-semibold">Loading 360° panorama…</span>
        </>
      )}
    </div>
  );
}
