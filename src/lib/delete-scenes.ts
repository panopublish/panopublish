import { supabase } from "@/integrations/supabase/client";

type Scene = { id: string; streetview_photo_id?: string | null; streetview_status?: string };

// Call before local removal. Retain local records on any uncertain provider result.
export async function removeMappedScenes(tourId: string, scenes: Scene[], reset = false) {
  if (
    scenes.some(
      (p) =>
        !p.streetview_photo_id?.trim() &&
        ["PROCESSING", "PUBLISHED"].includes(p.streetview_status ?? ""),
    )
  ) {
    throw new Error("Some published photos have missing Google IDs. Removal stopped.");
  }
  const ids = scenes.map((p) => p.streetview_photo_id).filter((id): id is string => !!id?.trim());
  if (!ids.length) return;
  const targets = reset
    ? {
        photo_ids: ids,
        scene_ids: scenes.filter((p) => p.streetview_photo_id?.trim()).map((p) => p.id),
      }
    : { photo_ids: ids };
  const { data, error } = await supabase.functions.invoke("streetview-publish", {
    body: { action: "batch_delete_photos", tour_id: tourId, ...targets },
  });
  if (error) throw error;
  if (
    reset &&
    data?.success &&
    (data.successful_ids?.length !== ids.length ||
      !ids.every((id) => data.successful_ids.includes(id)))
  ) {
    throw new Error("Google photo mappings changed. Refresh the tour before continuing.");
  }
  if (!data?.success) {
    const removed = scenes.filter((p) => data?.successful_ids?.includes(p.streetview_photo_id));
    for (const p of removed) {
      const result = await supabase
        .from("photos")
        .update({
          streetview_photo_id: null,
          streetview_status: "NOT_PUBLISHED",
          streetview_share_link: null,
        })
        .eq("tour_id", tourId)
        .eq("id", p.id)
        .eq("streetview_photo_id", p.streetview_photo_id);
      if (result.error) throw new Error("Partial Google deletion. Local reconciliation failed.");
    }
    throw new Error(data?.error || "Google deletion not confirmed. Refresh the tour.");
  }
}
