import "server-only";
import { DEMO_PASSWORD_HASH, DEMO_SESSIONS } from "@/constants/lab";
import type { DemoUser } from "@/types/lab";

const users = new Map<string, DemoUser>();

/**
 * An in-memory stand-in for a database, used by the request lab. Like a real
 * users table it stores a column clients must never see: passwordHash.
 */
export const db = {
  sessions: {
    async findUser(authorization: string | null) {
      return authorization === null ? undefined : DEMO_SESSIONS.get(authorization);
    },
  },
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
