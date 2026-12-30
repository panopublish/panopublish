export const activationSql = `
WITH cohort AS (
 SELECT id, datetime(created_at) joined FROM profiles
 WHERE created_at >= date('now', ?) AND datetime(created_at) BETWEEN date('now', ?) AND datetime('now')
), progress AS (
 SELECT c.id, c.joined,
   min(datetime(t.created_at)) AS first_tour,
   max(CASE WHEN t.has_been_published=1 OR t.status='published' THEN 1 ELSE 0 END) AS published,
   min((SELECT min(datetime(p.uploaded_at)) FROM photos p
        WHERE p.tour_id=t.id AND p.user_id=c.id)) AS first_upload
 FROM cohort c LEFT JOIN tours t ON t.user_id=c.id
 GROUP BY c.id
)
SELECT date(joined) AS day, count(*) AS registrations,
 count(first_tour) AS tours, count(first_upload) AS uploads,
 count(*) FILTER (WHERE first_upload IS NOT NULL AND published=1) AS published,
 avg(CASE WHEN first_tour >= joined THEN (unixepoch(first_tour)-unixepoch(joined))/60.0 END) AS minutes
FROM progress GROUP BY day ORDER BY day`;

export type CohortDay = {
  day: string;
  registrations: number;
  tours: number;
  uploads: number;
  published: number;
  minutes: number | null;
};
export async function activation(db: any, days: number) {
  const since = "-" + (days - 1) + " days";
  const { results } = await db.prepare(activationSql).bind(since, since).all();
  return { rows: results as CohortDay[], updated: Date.now() };
}
