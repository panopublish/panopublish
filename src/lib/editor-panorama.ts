// Preserve legacy hosts, signed URLs and local previews verbatim.
export function editorImageUrl(
  source: string,
  origin = typeof window === "undefined" ? "" : window.location.origin,
  variant = "4096-v1",
) {
  if (!source) return "";
  try {
    const url = new URL(source, origin);
    if (url.origin !== origin || !url.pathname.startsWith("/api/files/") || url.search || url.hash)
      return source;
    url.searchParams.set("editor", variant);
    return url.href;
  } catch {
    return source;
  }
}

export function editorThumbnail(photo: { file_url: string; thumbnail_url?: string | null }) {
  if (photo.thumbnail_url && photo.thumbnail_url !== photo.file_url) return photo.thumbnail_url;
  return editorImageUrl(photo.file_url, undefined, "360-v1");
}

// Use the same cacheable URL in the viewer. Keep no unbounded collection of decoded images.
export function loadEditorImage(
  url: string,
  priority: "high" | "low",
  finish: (success: boolean) => void,
) {
  let image: HTMLImageElement | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let attempt = 0;
  let stopped = false;
  function clear() {
    clearTimeout(timer);
    if (image) {
      image.onload = image.onerror = null;
      image.removeAttribute("src");
      image = undefined;
    }
  }
  function start() {
    const current = new Image();
    image = current;
    current.fetchPriority = priority;
    function settle(ok: boolean) {
      if (stopped || image !== current) return;
      if (ok) {
        clearTimeout(timer);
        image = undefined;
        finish(true);
        return;
      }
      clear();
      if (++attempt < 3) timer = setTimeout(start, attempt * 600);
      else finish(false);
    }
    current.onerror = () => settle(false);
    current.onload = () => {
      if (current.decode)
        current.decode().then(
          () => settle(true),
          () => settle(false),
        );
      else settle(true);
    };
    timer = setTimeout(() => settle(false), 20000);
    current.src = url;
  }
  start();
  return () => {
    stopped = true;
    clear();
  };
}
