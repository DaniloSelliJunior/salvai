import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "./index";
import type { Tx } from "./lessons";
import type { Db } from "./open";
import { users } from "./schema";

export type User = typeof users.$inferSelect;

// Until login exists there is a single user, created on first use.
//
// The read and the insert run in one synchronous transaction, with no await
// in between: nothing else in this process can run between them, and
// better-sqlite3 throws if the callback returns a promise. "immediate" takes
// the write lock at BEGIN, so another process waits instead of also reading
// "no user" and inserting a second one.
export function ensureSingleUser(db: Db): User {
  return db.transaction(
    (tx) => {
      const existing = tx
        .select()
        .from(users)
        .orderBy(asc(users.createdAt))
        .get();
      if (existing) return existing;
      return tx.insert(users).values({ name: "Estudante" }).returning().get();
    },
    { behavior: "immediate" },
  );
}

// The only place that knows who the user is. In stage 10 it reads the login
// session instead.
export async function getCurrentUser(): Promise<User> {
  return ensureSingleUser(await getDb());
}

// Whether the user already accepted the privacy notice of the free AI tier
// (docs/especificacao.md, section 4): it is shown before the first reading only.
export function hasAcceptedAiPrivacy(db: Db | Tx, userId: string): boolean {
  const row = db.select({ at: users.aiPrivacyAcceptedAt }).from(users).where(eq(users.id, userId)).get();
  return row?.at != null;
}

// Outside an upload (which records it with the reading, insertMaterial()).
// The first acceptance is the one that counts.
export function acceptAiPrivacy(db: Db | Tx, userId: string, now: Date) {
  db.update(users).set({ aiPrivacyAcceptedAt: now }).where(and(eq(users.id, userId), isNull(users.aiPrivacyAcceptedAt))).run();
}
