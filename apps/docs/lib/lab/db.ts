import "server-only";
import { memoryRateLimitStore, type RateLimitStore } from "mitionjs/protect";
import { DEMO_PASSWORD_HASH, DEMO_SESSIONS } from "@/constants/lab";
import type { DemoUser } from "@/types/lab";

const users = new Map<string, DemoUser>();
let rateLimitStore = memoryRateLimitStore();

/** Forwards to the current store, so `resetLab()` can start the counts again. */
const rateLimits: RateLimitStore = {
  take: (key, limit, windowMs) => rateLimitStore.take(key, limit, windowMs),
};

/**
 * An in-memory stand-in for a database, used by the request lab. Like a real
 * users table it stores a column clients must never see: passwordHash.
 */
export const db = {
  sessions: {
    async findUser(token: string) {
      return DEMO_SESSIONS.get(token);
    },
  },
  /** Where the route's rate limit keeps its counts, as a shared store such as Redis would. */
  rateLimits,
  users: {
    async update(id: string, data: { name: string; bio?: string }): Promise<DemoUser> {
      const user = { id, ...data, passwordHash: DEMO_PASSWORD_HASH };
      users.set(id, user);
      return user;
    },
    async find(id: string): Promise<DemoUser | undefined> {
      return users.get(id);
    },
  },
};

/**
 * Forgets what earlier lab runs stored. The dev server renders the home page
 * on every request, and without this the rate limit would refuse every
 * request after the first page load.
 */
export function resetLab(): void {
  users.clear();
  rateLimitStore = memoryRateLimitStore();
}
