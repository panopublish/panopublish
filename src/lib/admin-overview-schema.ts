import { z } from "zod";

const timestamp = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
  .refine((value) => Number.isFinite(Date.parse(value.replace(" ", "T") + "Z")));
const count = z.number().finite().nonnegative();

export const overviewSchema = z.object({
  stats: z.object({
    users: count,
    active: count,
    online: count,
    subscriptions: count,
    stamp: timestamp,
  }),
  tours: z.object({ tours: count, published: count }),
  media: z.object({ photos: count, views: count, bytes: count, measured: count }),
  trend: z.array(z.object({ day: z.string(), n: count })),
  recent: z.array(z.object({ label: z.string(), seen: timestamp })),
});
