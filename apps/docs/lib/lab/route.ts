import { mition, MitionError } from "mitionjs";
import { bearer, rateLimit } from "mitionjs/protect";
import { z } from "zod";
import { db } from "./db";

const api = mition({ headers: { "x-api-version": "1" } });

const authed = api
  .use(
    bearer(async (token) => {
      const user = await db.sessions.findUser(token);
      return user && { user };
    }),
  )
  .use(rateLimit({ key: ({ ctx }) => ctx.user.id, limit: 10, windowMs: 60_000, store: db.rateLimits }));

export const PATCH = authed
  .params(z.object({ id: z.string() }))
  .body(
    z.object({
      name: z.string().trim().min(1).max(60),
      bio: z.string().max(280).optional(),
    }),
  )
  .output(z.object({ id: z.string(), name: z.string(), bio: z.string().optional() }))
  .handle(({ params, body, ctx }) => {
    if (params.id !== ctx.user.id) throw new MitionError(403);
    return db.users.update(params.id, body);
  });
