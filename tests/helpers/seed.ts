import { eq } from "drizzle-orm";
import { nameFields } from "../../src/domain/name-key";
import type { Db } from "../../src/db/open";
import { courses, events, materials, scheduleSlots, terms } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";

// Small builders for database tests. Each returns the inserted row.
export function seed(db: Db) {
  const userId = ensureSingleUser(db).id;

  return {
    userId,

    term(name = "2026/2", startDate = "2026-08-05", endDate = "2026-12-11") {
      return db.insert(terms).values({ userId, ...nameFields(name), startDate, endDate }).returning().get();
    },

    course(termId: string, name = "Cálculo") {
      return db.insert(courses).values({ termId, ...nameFields(name) }).returning().get();
    },

    material(termId: string, courseId: string | null = null, sha256 = crypto.randomUUID()) {
      return db
        .insert(materials)
        .values({ termId, courseId, originalName: "plano.pdf", mimeType: "application/pdf", sizeBytes: 10, sha256 })
        .returning()
        .get();
    },

    // The term comes from the course unless the test overrides it.
    slot(courseId: string, values: Partial<typeof scheduleSlots.$inferInsert> = {}) {
      const termId = db.select({ termId: courses.termId }).from(courses).where(eq(courses.id, courseId)).get()?.termId;
      return db
        .insert(scheduleSlots)
        .values({ termId: termId ?? "", courseId, weekday: 1, startTime: "08:00", endTime: "10:00", ...values })
        .returning()
        .get();
    },

    holiday(termId: string, date: string, title = "Feriado") {
      return db.insert(events).values({ termId, kind: "holiday", title, date }).returning().get();
    },
  };
}
